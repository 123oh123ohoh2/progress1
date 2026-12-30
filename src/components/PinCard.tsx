import { Bookmark, Heart, MessageCircle } from 'lucide-react';
import type {
  CardDensityPreset,
  CardRadiusPreset,
  MakerProfile,
  ProgressPin,
  SavedBoard,
} from '../types/studio';
import {
  formatCommentingLabel,
  type CommentingPresenceUser,
} from '../utils/commentPresence';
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
  activeCommenters?: CommentingPresenceUser[];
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

function CommentingMiniAvatar({ commenter }: { commenter: CommentingPresenceUser }) {
  const imageUrl =
    commenter.avatarImageUrl ||
    (!commenter.avatarSticker ? '/assets/aistudio/default_572b07e7.jpg' : undefined);

  if (imageUrl) {
    return (
      <span className="w-5 h-5 rounded-full ring-2 ring-white overflow-hidden shrink-0 bg-[#eceae4] block">
        <img
          src={imageUrl}
          alt={commenter.name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover block"
        />
      </span>
    );
  }

  if (commenter.avatarSticker) {
    return (
      <span className="w-5 h-5 rounded-full ring-2 ring-white overflow-hidden shrink-0 bg-[#f6f4ef] flex items-center justify-center p-0.5">
        <img
          src={commenter.avatarSticker}
          alt={commenter.name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain block"
        />
      </span>
    );
  }

  return (
    <span
      className="w-5 h-5 rounded-full ring-2 ring-white shrink-0 flex items-center justify-center text-[8px] font-bold text-white leading-none"
      style={{ backgroundColor: commenter.avatarColor || '#5B6270' }}
    >
      {commenter.avatarInitials || commenter.handle.slice(0, 2).toUpperCase()}
    </span>
  );
}

export function PinCard({
  pin,
  author,
  boards,
  radiusPreset,
  densityPreset,
  showCaptions,
  activeCommenters = [],
  onOpenPin,
  onToggleLike,
  onQuickSave,
  onOpenMaker,
}: PinCardProps) {
  const radiusClass = getCardRadiusClass(radiusPreset);
  const isSaved = isPinSavedAnywhere(boards, pin.id);
  const paddingClass = densityPreset === 'compact' ? 'p-3' : 'p-4';
  const hasCommenters = activeCommenters.length > 0;
  const visibleCommenters = activeCommenters.slice(0, 3);
  const commentingLabel = formatCommentingLabel(activeCommenters);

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

        {/* Subtle gradient scrim for action legibility (always subtle on touch, hover on desktop) */}
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/30 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 studio-smooth"
          aria-hidden="true"
        />

        {/* Top-right Pinterest Quick Save (icon only) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onQuickSave(pin.id);
          }}
          aria-label={isSaved ? `Saved ${pin.title}` : `Save ${pin.title}`}
          title={isSaved ? 'Saved' : 'Save'}
          className="absolute top-3 right-3 w-8 h-8 rounded-lg flex items-center justify-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 studio-smooth cursor-pointer shadow-sm"
          style={{
            backgroundColor: isSaved ? 'var(--studio-ink)' : 'var(--studio-accent)',
            color: isSaved ? 'var(--studio-surface)' : 'var(--studio-accent-ink)',
          }}
        >
          <Bookmark size={15} className={isSaved ? 'fill-current' : ''} />
        </button>

        {/* Bottom-left Quick Stats */}
        <div
          className={`absolute bottom-3 left-3 flex items-center gap-2 studio-smooth ${
            hasCommenters
              ? 'opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100'
              : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100'
          }`}
        >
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

        {/* Live Commenting Pill (clean white pill, no outline, bottom-right over visual) */}
        {hasCommenters && (
          <div
            data-testid={`pin-commenting-pill-${pin.id}`}
            className="pointer-events-none select-none absolute bottom-2.5 right-2.5 z-10 inline-flex items-center gap-1.5 rounded-full bg-white text-[#181715] px-2 py-1 shadow-[0_2px_10px_rgba(0,0,0,0.16)] max-w-[calc(100%-20px)]"
          >
            <div className="flex items-center -space-x-1.5 shrink-0">
              {visibleCommenters.map((commenter) => (
                <CommentingMiniAvatar
                  key={commenter.handle.toLowerCase()}
                  commenter={commenter}
                />
              ))}
            </div>
            <span className="text-[11px] font-medium leading-none tracking-tight truncate pr-0.5">
              {commentingLabel}
            </span>
          </div>
        )}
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
