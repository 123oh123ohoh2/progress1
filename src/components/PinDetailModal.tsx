import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Heart,
  Send,
  SmilePlus,
  Trash2,
  X,
} from 'lucide-react';
import type { MakerProfile, ProgressPin, SavedBoard } from '../types/studio';
import { tokenToStickerUrl } from '../utils/backendAdapter';
import { MakerAvatar } from './MakerAvatar';
import { PinSpecimenVisual } from './PinSpecimenVisual';
import { StickerPicker } from './StickerPicker';
import { DisplayBadgeIcon } from './UserBadges';

interface PinDetailModalProps {
  pin: ProgressPin;
  author?: MakerProfile;
  currentUserId?: string;
  boards: SavedBoard[];
  onClose: () => void;
  onToggleLike: (pinId: string) => void;
  onToggleSaveToBoard: (boardId: string, pinId: string) => void;
  onAddComment: (pinId: string, text: string, stickerUrl?: string) => void;
  onToggleFollow: (makerId: string) => void;
  onOpenDM: (makerId: string) => void;
  onOpenMaker?: (makerId: string) => void;
  onDeletePin?: (pinId: string) => void;
}

function renderInlineTokens(text: string): ReactNode[] {
  const tokenRe = /(:[a-z0-9_]+:|https?:\/\/[^\s<]+)/gi;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith(':') && token.endsWith(':')) {
      const url = tokenToStickerUrl(token.slice(1, -1));
      if (url) {
        nodes.push(
          <img
            key={`stk-${keyIdx++}`}
            src={url}
            alt={token}
            referrerPolicy="no-referrer"
            className="inline-block w-5 h-5 object-contain align-text-bottom mx-0.5"
          />
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(
        <a
          key={`lnk-${keyIdx++}`}
          href={token}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:opacity-80 break-all"
          style={{ color: 'var(--studio-accent)' }}
        >
          {token}
        </a>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export function PinDetailModal({
  pin,
  author,
  currentUserId = 'me',
  boards,
  onClose,
  onToggleLike,
  onToggleSaveToBoard,
  onAddComment,
  onToggleFollow,
  onOpenDM,
  onOpenMaker,
  onDeletePin,
}: PinDetailModalProps) {
  const [commentText, setCommentText] = useState('');
  const [commentSticker, setCommentSticker] = useState<string | undefined>(undefined);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedBoardId, setSelectedBoardId] = useState(boards[0]?.id ?? '');
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [brokenUrls, setBrokenUrls] = useState<Record<string, boolean>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setActiveImageIdx(0);
    setConfirmDelete(false);
  }, [pin.id]);

  const mediaImages = useMemo(() => {
    const raw = [pin.imageUrl, ...(pin.galleryImages ?? [])].filter(
      (u): u is string => Boolean(u)
    );
    return Array.from(new Set(raw)).filter((u) => !brokenUrls[u]);
  }, [pin.imageUrl, pin.galleryImages, brokenUrls]);

  useEffect(() => {
    if (activeImageIdx >= mediaImages.length && mediaImages.length > 0) {
      setActiveImageIdx(0);
    }
  }, [activeImageIdx, mediaImages.length]);

  const handleCommentSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed && !commentSticker) return;
    onAddComment(pin.id, trimmed, commentSticker);
    setCommentText('');
    setCommentSticker(undefined);
    setPickerOpen(false);
  };

  const isSavedInSelected = boards
    .find((b) => b.id === selectedBoardId)
    ?.pinIds.includes(pin.id);

  const isOwnPin = Boolean(
    onDeletePin &&
      (pin.authorId === currentUserId || (author && author.id === currentUserId))
  );

  const currentGalleryImage = mediaImages[activeImageIdx];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] rounded-2xl border overflow-hidden grid grid-cols-1 md:grid-cols-12 animate-modal-enter shadow-2xl"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-ink)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: Visual Canvas / Multi-Photo Gallery */}
        <div
          className="md:col-span-7 relative flex flex-col items-center justify-center overflow-hidden min-h-[260px] md:min-h-[520px]"
          style={{ backgroundColor: 'var(--studio-surface-muted)' }}
        >
          {currentGalleryImage ? (
            <>
              <div className="relative flex-1 w-full flex items-center justify-center p-3 min-h-[240px]">
                <img
                  src={currentGalleryImage}
                  alt={pin.title}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenUrls((prev) => ({
                      ...prev,
                      [currentGalleryImage]: true,
                    }))
                  }
                  className="max-h-[64vh] w-full object-contain rounded-lg"
                />

                {mediaImages.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImageIdx(
                          (idx) => (idx - 1 + mediaImages.length) % mediaImages.length
                        )
                      }
                      aria-label="Previous photo"
                      className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                    >
                      <ChevronLeft size={18} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImageIdx((idx) => (idx + 1) % mediaImages.length)
                      }
                      aria-label="Next photo"
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                    >
                      <ChevronRight size={18} />
                    </button>
                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-mono-tabular bg-black/65 text-white">
                      {activeImageIdx + 1} / {mediaImages.length}
                    </span>
                  </>
                )}
              </div>

              {mediaImages.length > 1 && (
                <div
                  className="w-full px-3 py-2.5 border-t flex items-center gap-2 overflow-x-auto studio-scrollbar"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor: 'var(--studio-surface)',
                  }}
                >
                  {mediaImages.map((imgUrl, idx) => {
                    const active = idx === activeImageIdx;
                    return (
                      <button
                        key={imgUrl}
                        type="button"
                        onClick={() => setActiveImageIdx(idx)}
                        aria-label={`View photo ${idx + 1}`}
                        className={`w-14 h-14 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer studio-smooth ${
                          active ? 'opacity-100 scale-100' : 'opacity-65 hover:opacity-100'
                        }`}
                        style={{
                          borderColor: active
                            ? 'var(--studio-accent)'
                            : 'transparent',
                        }}
                      >
                        <img
                          src={imgUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <PinSpecimenVisual pin={pin} className="w-full h-full max-h-[75vh] object-contain" />
          )}
        </div>

        {/* Right: Details, Rich Body, Board Picker & Comments */}
        <div
          className="md:col-span-5 flex flex-col max-h-[90vh] border-t md:border-t-0 md:border-l"
          style={{ borderColor: 'var(--studio-border)' }}
        >
          {/* Top Bar */}
          <div
            className="px-5 py-3.5 border-b flex items-center justify-between gap-3"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <button
              type="button"
              onClick={() => onOpenMaker?.(author?.handle ?? pin.authorId)}
              className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-85 studio-smooth cursor-pointer"
            >
              <MakerAvatar maker={author} size="md" />
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate flex items-center">
                  <span className="truncate">{author?.name ?? pin.authorId}</span>
                  <DisplayBadgeIcon badgeId={author?.displayBadge} size={15} />
                </div>
                <div
                  className="text-xs font-mono-tabular truncate"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  @{author?.handle ?? pin.authorId} · {pin.createdAt}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              {author && author.id !== currentUserId && (
                <>
                  <button
                    type="button"
                    onClick={() => onToggleFollow(author.id)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border studio-smooth cursor-pointer whitespace-nowrap"
                    style={{
                      borderColor: 'var(--studio-border)',
                      backgroundColor: author.following
                        ? 'var(--studio-surface-muted)'
                        : 'var(--studio-ink)',
                      color: author.following
                        ? 'var(--studio-ink)'
                        : 'var(--studio-surface)',
                    }}
                  >
                    {author.following ? 'Following' : 'Follow'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDM(author.id);
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium border studio-smooth cursor-pointer whitespace-nowrap"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    DM
                  </button>
                </>
              )}

              {isOwnPin && (
                confirmDelete ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onDeletePin?.(pin.id)}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-600 text-white cursor-pointer"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2 py-1 rounded-lg text-xs border cursor-pointer"
                      style={{ borderColor: 'var(--studio-border)' }}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    aria-label="Delete entry"
                    title="Delete entry"
                    className="p-1.5 rounded-lg hover:text-rose-500 studio-smooth cursor-pointer"
                  >
                    <Trash2 size={16} />
                  </button>
                )
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close pin detail"
                className="p-1.5 rounded-lg hover:opacity-75 studio-smooth cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto studio-scrollbar p-5 space-y-4">
            <div>
              <div
                className="text-xs font-mono-tabular mb-1.5 capitalize"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                {pin.category} · {pin.tags.join(' · ')}
              </div>
              <h2
                id="pin-modal-title"
                className="font-display text-xl font-bold leading-snug tracking-tight"
              >
                {renderInlineTokens(pin.title)}
              </h2>

              {pin.bodyBlocks && pin.bodyBlocks.length > 0 ? (
                <div className="mt-3 space-y-3">
                  {pin.bodyBlocks.map((block, idx) => {
                    if (block.type === 'heading') {
                      return (
                        <h3
                          key={`blk-${idx}`}
                          className="font-display text-base font-bold leading-snug pt-1"
                        >
                          {renderInlineTokens(block.text)}
                        </h3>
                      );
                    }
                    if (block.type === 'quote') {
                      return (
                        <blockquote
                          key={`blk-${idx}`}
                          className="pl-3 border-l-2 italic text-sm leading-relaxed"
                          style={{
                            borderColor: 'var(--studio-accent)',
                            color: 'var(--studio-ink-muted)',
                          }}
                        >
                          {renderInlineTokens(block.text)}
                        </blockquote>
                      );
                    }
                    if (block.type === 'image') {
                      if (brokenUrls[block.src]) return null;
                      const galleryIdx = mediaImages.indexOf(block.src);
                      return (
                        <button
                          key={`blk-${idx}`}
                          type="button"
                          onClick={() => {
                            if (galleryIdx >= 0) setActiveImageIdx(galleryIdx);
                          }}
                          className="block w-full rounded-xl overflow-hidden border text-left cursor-pointer hover:opacity-95 studio-smooth"
                          style={{ borderColor: 'var(--studio-border)' }}
                        >
                          <img
                            src={block.src}
                            alt={block.alt || pin.title}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenUrls((prev) => ({
                                ...prev,
                                [block.src]: true,
                              }))
                            }
                            className="w-full max-h-72 object-cover block"
                          />
                        </button>
                      );
                    }
                    if (block.type === 'video') {
                      return (
                        <video
                          key={`blk-${idx}`}
                          src={block.src}
                          controls
                          preload="metadata"
                          className="w-full rounded-xl border max-h-72 bg-black"
                          style={{ borderColor: 'var(--studio-border)' }}
                        />
                      );
                    }
                    if (block.type === 'embed') {
                      return block.kind === 'youtube' ? (
                        <div
                          key={`blk-${idx}`}
                          className="aspect-video w-full rounded-xl overflow-hidden border bg-black"
                          style={{ borderColor: 'var(--studio-border)' }}
                        >
                          <iframe
                            src={block.src}
                            title="YouTube video embed"
                            className="w-full h-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                            referrerPolicy="strict-origin-when-cross-origin"
                            allowFullScreen
                            loading="lazy"
                          />
                        </div>
                      ) : (
                        <div
                          key={`blk-${idx}`}
                          className="w-full rounded-xl overflow-hidden border"
                          style={{ borderColor: 'var(--studio-border)' }}
                        >
                          <iframe
                            src={block.src}
                            title="Spotify embed"
                            width="100%"
                            height="152"
                            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                            loading="lazy"
                          />
                        </div>
                      );
                    }
                    return (
                      <p
                        key={`blk-${idx}`}
                        className="text-sm leading-relaxed whitespace-pre-line"
                        style={{ color: 'var(--studio-ink-muted)' }}
                      >
                        {renderInlineTokens(block.text)}
                      </p>
                    );
                  })}
                </div>
              ) : (
                <p
                  className="mt-2.5 text-sm leading-relaxed whitespace-pre-line"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  {renderInlineTokens(pin.note)}
                </p>
              )}
            </div>

            {/* Save to Board Row */}
            <div
              className="p-3 rounded-xl border flex items-center gap-2"
              style={{
                borderColor: 'var(--studio-border)',
                backgroundColor: 'var(--studio-surface-muted)',
              }}
            >
              <select
                aria-label="Select board to save pin"
                value={selectedBoardId}
                onChange={(e) => setSelectedBoardId(e.target.value)}
                className="flex-1 min-w-0 bg-transparent text-xs font-medium focus:outline-none cursor-pointer"
              >
                {boards.map((board) => (
                  <option
                    key={board.id}
                    value={board.id}
                    style={{ backgroundColor: 'var(--studio-surface)', color: 'var(--studio-ink)' }}
                  >
                    {board.name} ({board.pinIds.length})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => selectedBoardId && onToggleSaveToBoard(selectedBoardId, pin.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: isSavedInSelected
                    ? 'var(--studio-ink)'
                    : 'var(--studio-accent)',
                  color: isSavedInSelected
                    ? 'var(--studio-surface)'
                    : 'var(--studio-accent-ink)',
                }}
              >
                <Bookmark size={13} className={isSavedInSelected ? 'fill-current' : ''} />
                <span>{isSavedInSelected ? 'Saved' : 'Save to Board'}</span>
              </button>
            </div>

            {/* Like & Stats Row */}
            <div className="flex items-center gap-4 text-xs font-mono-tabular">
              <button
                type="button"
                onClick={() => onToggleLike(pin.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border studio-smooth cursor-pointer"
                style={{ borderColor: 'var(--studio-border)' }}
              >
                <Heart
                  size={14}
                  className={pin.likedByMe ? 'fill-current text-rose-500' : ''}
                />
                <span>{pin.likes} likes</span>
              </button>
              <span style={{ color: 'var(--studio-ink-muted)' }}>
                {pin.saves} saves · {pin.comments.length} comments
              </span>
            </div>

            {/* Comments Thread */}
            <div
              className="pt-4 border-t space-y-3"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              <h3 className="text-xs font-semibold tracking-tight uppercase opacity-70">
                Discussion
              </h3>
              {pin.comments.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
                  No notes yet. Share feedback or ask how this was built.
                </p>
              ) : (
                <ul className="space-y-3">
                  {pin.comments.map((comment) => (
                    <li key={comment.id} className="text-sm">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">@{comment.authorHandle}</span>
                        <span
                          className="font-mono-tabular"
                          style={{ color: 'var(--studio-ink-muted)' }}
                        >
                          {comment.createdAt}
                        </span>
                      </div>
                      {comment.text && (
                        <p className="mt-0.5 text-[13px] leading-relaxed">
                          {renderInlineTokens(comment.text)}
                        </p>
                      )}
                      {comment.stickerUrl && (
                        <div
                          className="mt-1.5 inline-flex p-1.5 rounded-xl border"
                          style={{
                            backgroundColor: 'var(--studio-sticker-bg)',
                            borderColor: 'var(--studio-border)',
                          }}
                        >
                          <img
                            src={comment.stickerUrl}
                            alt="Comment sticker"
                            referrerPolicy="no-referrer"
                            className="w-16 h-16 object-contain"
                          />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Comment Composer */}
          <form
            onSubmit={handleCommentSubmit}
            className="relative p-3.5 border-t space-y-2"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            {pickerOpen && (
              <div className="absolute bottom-full left-3 right-3 mb-2 z-20">
                <StickerPicker
                  compact
                  selectedUrl={commentSticker}
                  onClose={() => setPickerOpen(false)}
                  onSelect={(s) => {
                    setCommentSticker(s.url);
                    setPickerOpen(false);
                  }}
                />
              </div>
            )}

            {commentSticker && (
              <div className="flex items-center gap-2">
                <div
                  className="inline-flex items-center gap-2 px-2 py-1 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--studio-sticker-bg)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <img
                    src={commentSticker}
                    alt="Selected sticker"
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setCommentSticker(undefined)}
                    aria-label="Remove selected sticker"
                    className="p-0.5 text-[#181715]/70 hover:text-[#181715] cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPickerOpen((o) => !o)}
                aria-label="Attach cat sticker to comment"
                className="p-2 rounded-lg border studio-smooth cursor-pointer shrink-0"
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundColor: pickerOpen ? 'var(--studio-surface-muted)' : 'transparent',
                }}
              >
                <SmilePlus size={16} />
              </button>
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment..."
                aria-label="Write a comment"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm border bg-transparent focus:outline-none"
                style={{ borderColor: 'var(--studio-border)' }}
              />
              <button
                type="submit"
                disabled={!commentText.trim() && !commentSticker}
                aria-label="Post comment"
                className="p-2 rounded-lg studio-smooth cursor-pointer disabled:opacity-40 shrink-0"
                style={{
                  backgroundColor: 'var(--studio-accent)',
                  color: 'var(--studio-accent-ink)',
                }}
              >
                <Send size={15} />
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
