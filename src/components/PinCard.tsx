import { Bookmark, Heart, MessageCircle } from 'lucide-react';
import type {
  CardDensityPreset,
  CardRadiusPreset,
  MakerProfile,
  ProgressPin,
  SavedBoard,
} from '../types/studio';
import { getCardRadiusClass, isPinSavedAnywhere } from '../utils/studioLogic';
import { MakerAvatar } from './MakerAvatar';
import { PinSpecimenVisual } from './PinSpecimenVisual';
import { DisplayBadgeIcon } from './UserBadges';

interface PinCardProps {
  pin: ProgressPin;
  author?: MakerProfile;
  boards: SavedBoard[];
  radiusPreset: CardRadiusPreset;
  densityPreset: CardDensityPreset;
  showCaptions: boolean;
  onOpenPin: (pinId: string) => void;
  onToggleLike: (pinId: string) => void;
  onQuickSave: (pinId: string) => void;
  onOpenMaker: (makerId: string) => void;
}

const ASPECT_CLASS_MAP: Record<ProgressPin['aspectRatio'], string> = {
  '3/4': 'aspect-[3/4]',
  '4/5': 'aspect-[4/5]',
  '1/1': 'aspect-square',
  '4/3': 'aspect-[4/3]',
  '16/10': 'aspect-[16/10]',
};

export function PinCard({
  pin,
  author,
  boards,
  radiusPreset,
  densityPreset,
  showCaptions,
  onOpenPin,
  onToggleLike,
  onQuickSave,
  onOpenMaker,
}: PinCardProps) {
  const radiusClass = getCardRadiusClass(radiusPreset);
  const isSaved = isPinSavedAnywhere(boards, pin.id);
  const paddingClass = densityPreset === 'compact' ? 'p-3' : 'p-4';

  const topRadiusClass =
    radiusPreset === 'sharp'
      ? 'rounded-t-[5px]'
      : radiusPreset === 'round'
      ? 'rounded-t-[23px]'
      : 'rounded-t-[15px]';

  return (
    <article
      className={`group relative overflow-visible border studio-smooth hover:-translate-y-0.5 ${radiusClass}`}
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
      }}
    >
      {/* Visual Surface */}
      <div className={`relative w-full overflow-hidden ${topRadiusClass} ${ASPECT_CLASS_MAP[pin.aspectRatio]}`}>
        <button
          type="button"
          onClick={() => onOpenPin(pin.id)}
          aria-label={`Open ${pin.title}`}
          className="w-full h-full block text-left focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer"
        >
          <PinSpecimenVisual
            pin={pin}
            className="studio-smooth group-hover:scale-[1.02]"
          />
        </button>

        {/* Subtle gradient scrim on hover for action legibility */}
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/35 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 studio-smooth"
          aria-hidden="true"
        />

        {/* Top-right Pinterest Quick Save */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onQuickSave(pin.id);
          }}
          aria-label={isSaved ? `Saved ${pin.title}` : `Save ${pin.title}`}
          className="absolute top-3 right-3 px-3.5 py-1.5 rounded-lg text-xs font-semibold tracking-tight opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 studio-smooth cursor-pointer shadow-sm whitespace-nowrap"
          style={{
            backgroundColor: isSaved ? 'var(--studio-ink)' : 'var(--studio-accent)',
            color: isSaved ? 'var(--studio-surface)' : 'var(--studio-accent-ink)',
          }}
        >
          {isSaved ? 'Saved' : 'Save'}
        </button>

        {/* Bottom-left Quick Stats on Hover */}
        <div className="absolute bottom-3 left-3 flex items-center gap-2 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 studio-smooth">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleLike(pin.id);
            }}
            aria-label={pin.likedByMe ? `Unlike ${pin.title}` : `Like ${pin.title}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-black/70 text-white hover:bg-black/85 studio-smooth cursor-pointer"
          >
            <Heart
              size={13}
              className={pin.likedByMe ? 'fill-current text-rose-400' : ''}
            />
            <span className="font-mono-tabular">{pin.likes}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenPin(pin.id)}
            aria-label={`View ${pin.comments.length} comments on ${pin.title}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-black/70 text-white hover:bg-black/85 studio-smooth cursor-pointer"
          >
            <MessageCircle size={13} />
            <span className="font-mono-tabular">{pin.comments.length}</span>
          </button>
        </div>
      </div>

      {/* Card Body */}
      <div className={paddingClass}>
        <div
          className="text-[11px] font-mono-tabular capitalize mb-1 truncate"
          style={{ color: 'var(--studio-ink-muted)' }}
        >
          {pin.category} · {pin.createdAt}
        </div>
        <button
          type="button"
          onClick={() => onOpenPin(pin.id)}
          className="text-left w-full block cursor-pointer"
        >
          <h3 className="font-display text-[15px] font-semibold leading-snug tracking-tight line-clamp-2">
            {pin.title}
          </h3>
          {showCaptions && (
            <p
              className="mt-1.5 text-[13px] leading-relaxed line-clamp-2"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              {pin.note}
            </p>
          )}
        </button>

        {/* Clean Unboxed Metadata Footer (Zero-Pill Discipline) */}
        <div
          className="mt-3 pt-2.5 border-t flex items-center justify-between gap-2 text-xs"
          style={{
            borderColor: 'var(--studio-border)',
            color: 'var(--studio-ink-muted)',
          }}
        >
          <div className="inline-flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={() => author && onOpenMaker(author.id)}
              className="inline-flex items-center gap-1.5 min-w-0 hover:opacity-80 studio-smooth cursor-pointer"
              aria-label={`View profile for ${author?.name ?? 'maker'}`}
            >
              <MakerAvatar maker={author} size="xs" />
              <span className="truncate font-medium" style={{ color: 'var(--studio-ink)' }}>
                @{author?.handle ?? 'maker'}
              </span>
            </button>
            <DisplayBadgeIcon badgeId={author?.displayBadge} size={13} />
          </div>

          <div className="flex items-center gap-1.5 shrink-0 font-mono-tabular text-[11px]">
            <span>{pin.likes}</span>
            <Heart size={11} className={pin.likedByMe ? 'fill-current text-rose-500' : ''} />
            {isSaved && (
              <>
                <span aria-hidden="true">·</span>
                <Bookmark size={11} className="inline fill-current" style={{ color: 'var(--studio-accent)' }} />
              </>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
