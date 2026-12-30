import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Flag,
  Heart,
  ImagePlus,
  Send,
  SmilePlus,
  Trash2,
  X,
} from 'lucide-react';
import type { MakerProfile, ProgressPin, SavedBoard } from '../types/studio';
import {
  getActiveMentionQuery,
  parsePostRichSegments,
  tokenToStickerUrl,
} from '../utils/backendAdapter';
import {
  ChatImageAttachment,
  ChatImageLightbox,
  MentionAutocompletePopover,
  resizeChatImageToDataUrl,
} from './ChatMessageMedia';
import { MakerAvatar } from './MakerAvatar';
import { PinSpecimenVisual } from './PinSpecimenVisual';
import { StickerPicker } from './StickerPicker';
import { DisplayBadgeIcon } from './UserBadges';
import { EmoticonHoverBubble } from './EmoticonHoverBubble';

interface PinDetailModalProps {
  pin: ProgressPin;
  author?: MakerProfile;
  makersById?: Record<string, MakerProfile>;
  currentUserId?: string;
  boards: SavedBoard[];
  onClose: () => void;
  onToggleLike: (pinId: string) => void;
  onToggleSaveToBoard: (boardId: string, pinId: string) => void;
  onAddComment: (
    pinId: string,
    text: string,
    stickerUrl?: string,
    imageUrl?: string
  ) => void;
  onToggleFollow: (makerId: string) => void;
  onOpenDM: (makerId: string) => void;
  onOpenMaker?: (makerId: string) => void;
  onDeletePin?: (pinId: string) => void;
  onReportPin?: (pin: ProgressPin) => void;
  onSelectTopic?: (tag: string) => void;
  onCommentingChange?: (pinId: string, active: boolean) => void;
}

function renderTextAndMentions(
  chunk: string,
  keyPrefix: string,
  onOpenMaker?: (makerId: string) => void,
  onSelectTopic?: (tag: string) => void
): ReactNode[] {
  return parsePostRichSegments(chunk).map((seg, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (seg.type === 'mention') {
      if (onOpenMaker) {
        return (
          <button
            key={key}
            type="button"
            onClick={() => onOpenMaker(seg.handle)}
            className="font-medium underline-offset-2 hover:underline cursor-pointer"
            style={{ color: 'var(--studio-accent)' }}
          >
            @{seg.handle}
          </button>
        );
      }
      return (
        <span key={key} className="font-medium" style={{ color: 'var(--studio-accent)' }}>
          @{seg.handle}
        </span>
      );
    }
    if (seg.type === 'hashtag') {
      if (onSelectTopic) {
        return (
          <button
            key={key}
            type="button"
            onClick={() => onSelectTopic(seg.tag)}
            className="font-mono-tabular font-medium underline-offset-2 hover:underline cursor-pointer"
            style={{ color: 'var(--studio-accent)' }}
          >
            #{seg.tag}
          </button>
        );
      }
      return (
        <span key={key} className="font-mono-tabular font-medium" style={{ color: 'var(--studio-accent)' }}>
          #{seg.tag}
        </span>
      );
    }
    if (seg.type === 'url') {
      return (
        <a
          key={key}
          href={seg.url}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:opacity-80 break-all"
          style={{ color: 'var(--studio-accent)' }}
        >
          {seg.url}
        </a>
      );
    }
    return seg.text;
  });
}

function renderInlineTokens(
  text: string,
  onOpenMaker?: (makerId: string) => void,
  onSelectTopic?: (tag: string) => void
): ReactNode[] {
  const tokenRe = /:[a-z0-9_]+:/gi;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(
        ...renderTextAndMentions(
          text.slice(lastIndex, match.index),
          `txt-${keyIdx++}`,
          onOpenMaker,
          onSelectTopic
        )
      );
    }
    const token = match[0];
    const url = tokenToStickerUrl(token.slice(1, -1));
    if (url) {
      nodes.push(
        <EmoticonHoverBubble
          key={`stk-${keyIdx++}`}
          src={url}
          token={token}
          alt={token}
          className="w-5 h-5 object-contain block"
          wrapperClassName="inline-flex items-center align-text-bottom mx-0.5"
        />
      );
    } else {
      nodes.push(token);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(
      ...renderTextAndMentions(
        text.slice(lastIndex),
        `txt-${keyIdx++}`,
        onOpenMaker,
        onSelectTopic
      )
    );
  }
  return nodes;
}

export function PinDetailModal({
  pin,
  author,
  makersById = {},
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
  onReportPin,
  onSelectTopic,
  onCommentingChange,
}: PinDetailModalProps) {
  const makersList = useMemo(() => Object.values(makersById), [makersById]);
  const [commentText, setCommentText] = useState('');
  const [commentCursor, setCommentCursor] = useState(0);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [commentSticker, setCommentSticker] = useState<string | undefined>(undefined);
  const [commentImage, setCommentImage] = useState<string | undefined>(undefined);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedBoardId, setSelectedBoardId] = useState(
    () => boards.find((b) => b.pinIds.includes(pin.id))?.id ?? boards[0]?.id ?? ''
  );
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [brokenUrls, setBrokenUrls] = useState<Record<string, boolean>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const commentInputRef = useRef<HTMLInputElement>(null);
  const onCommentingChangeRef = useRef(onCommentingChange);
  onCommentingChangeRef.current = onCommentingChange;

  const isActivelyCommenting = Boolean(
    commentText.trim() || commentSticker || commentImage
  );

  useEffect(() => {
    if (!isActivelyCommenting) return;
    const pinId = pin.id;
    onCommentingChangeRef.current?.(pinId, true);
    const heartbeat = window.setInterval(() => {
      onCommentingChangeRef.current?.(pinId, true);
    }, 2_500);
    return () => {
      window.clearInterval(heartbeat);
      onCommentingChangeRef.current?.(pinId, false);
    };
  }, [pin.id, isActivelyCommenting]);

  const activeMention = useMemo(
    () => getActiveMentionQuery(commentText, commentCursor),
    [commentText, commentCursor]
  );

  const mentionCandidates = useMemo(() => {
    if (!activeMention || makersList.length === 0) return [];
    const q = activeMention.query.toLowerCase();
    return makersList
      .filter(
        (m) =>
          m.handle.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [activeMention, makersList]);

  useEffect(() => {
    setMentionIndex(0);
  }, [activeMention?.query]);

  useEffect(() => {
    setSelectedBoardId(
      boards.find((b) => b.pinIds.includes(pin.id))?.id ?? boards[0]?.id ?? ''
    );
    setActiveImageIdx(0);
    setConfirmDelete(false);
    setCommentText('');
    setCommentCursor(0);
    setCommentSticker(undefined);
    setCommentImage(undefined);
    setImageError(null);
    setPickerOpen(false);
    setLightboxUrl(null);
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

  const processCommentImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setImageError('Please choose an image file.');
      return;
    }
    setImageError(null);
    setImageBusy(true);
    try {
      const dataUrl = await resizeChatImageToDataUrl(file);
      setCommentImage(dataUrl);
    } catch {
      setImageError('Could not read that image.');
    } finally {
      setImageBusy(false);
    }
  };

  const handleCommentFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processCommentImageFile(file);
    }
    e.target.value = '';
  };

  const handleCommentPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((item) => item.type.startsWith('image/'));
    if (imgItem) {
      const file = imgItem.getAsFile();
      if (file) {
        e.preventDefault();
        void processCommentImageFile(file);
      }
    }
  };

  const insertMention = (maker: MakerProfile) => {
    if (!activeMention) return;
    const before = commentText.slice(0, activeMention.startIndex);
    const after = commentText.slice(activeMention.endIndex);
    const insertion = `@${maker.handle} `;
    const nextText = `${before}${insertion}${after}`;
    const nextPos = before.length + insertion.length;
    setCommentText(nextText);
    setCommentCursor(nextPos);
    setMentionIndex(0);
    window.requestAnimationFrame(() => {
      if (commentInputRef.current) {
        commentInputRef.current.focus();
        commentInputRef.current.setSelectionRange(nextPos, nextPos);
      }
    });
  };

  const handleCommentKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (mentionCandidates.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setMentionIndex((idx) => (idx + 1) % mentionCandidates.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setMentionIndex(
        (idx) => (idx - 1 + mentionCandidates.length) % mentionCandidates.length
      );
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      const target = mentionCandidates[mentionIndex] ?? mentionCandidates[0];
      if (target) insertMention(target);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setCommentCursor(0);
    }
  };

  const handleCommentSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (imageBusy) return;
    const trimmed = commentText.trim();
    if (!trimmed && !commentSticker && !commentImage) return;
    onAddComment(pin.id, trimmed, commentSticker, commentImage);
    setCommentText('');
    setCommentCursor(0);
    setCommentSticker(undefined);
    setCommentImage(undefined);
    setImageError(null);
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
    <>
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

              {!isOwnPin && onReportPin && (
                <button
                  type="button"
                  onClick={() => onReportPin(pin)}
                  aria-label="Report entry"
                  title="Report entry"
                  className="p-1.5 rounded-lg hover:text-rose-500 studio-smooth cursor-pointer"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  <Flag size={15} />
                </button>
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
                className="text-xs font-mono-tabular mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                <span className="capitalize">{pin.category}</span>
                {pin.tags.map((tag) => (
                  <span key={tag} className="inline-flex items-center gap-2">
                    <span aria-hidden="true">·</span>
                    {onSelectTopic ? (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTopic(tag);
                          onClose();
                        }}
                        className="hover:underline underline-offset-2 cursor-pointer"
                        style={{ color: 'var(--studio-ink-muted)' }}
                      >
                        #{tag}
                      </button>
                    ) : (
                      <span>#{tag}</span>
                    )}
                  </span>
                ))}
              </div>
              <h2
                id="pin-modal-title"
                className="font-display text-xl font-bold leading-snug tracking-tight"
              >
                {renderInlineTokens(pin.title, onOpenMaker, (tag) => {
                  onSelectTopic?.(tag);
                  onClose();
                })}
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
                        {renderInlineTokens(block.text, onOpenMaker, (tag) => {
                          onSelectTopic?.(tag);
                          onClose();
                        })}
                      </p>
                    );
                  })}
                </div>
              ) : (
                <p
                  className="mt-2.5 text-sm leading-relaxed whitespace-pre-line"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  {renderInlineTokens(pin.note, onOpenMaker, (tag) => {
                    onSelectTopic?.(tag);
                    onClose();
                  })}
                </p>
              )}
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
                <ul className="space-y-4">
                  {pin.comments.map((comment) => {
                    const commentMaker =
                      makersById[comment.authorId] ??
                      makersById[comment.authorHandle] ??
                      makersList.find(
                        (m) =>
                          m.handle.toLowerCase() ===
                            comment.authorHandle.toLowerCase() ||
                          m.id === comment.authorId
                      );
                    const displayName =
                      commentMaker?.name ||
                      comment.authorName ||
                      comment.authorHandle;
                    const avatarMaker: Partial<MakerProfile> = commentMaker ?? {
                      id: comment.authorId,
                      name: displayName,
                      handle: comment.authorHandle,
                      avatarInitials: (displayName || 'MK')
                        .slice(0, 2)
                        .toUpperCase(),
                      avatarColor: '#5B6270',
                    };
                    const isPostAuthor =
                      comment.authorId === pin.authorId ||
                      Boolean(
                        author &&
                          comment.authorHandle.toLowerCase() ===
                            author.handle.toLowerCase()
                      );
                    const roleText =
                      commentMaker?.role &&
                      commentMaker.role.trim().toLowerCase() !== 'maker'
                        ? commentMaker.role.trim()
                        : null;
                    const profileTarget =
                      commentMaker?.handle ||
                      commentMaker?.id ||
                      comment.authorHandle;
                    const canOpenProfile = Boolean(onOpenMaker);

                    return (
                      <li
                        key={comment.id}
                        className="flex items-start gap-2.5 text-sm"
                        data-testid="post-comment-item"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenMaker?.(profileTarget)}
                          disabled={!canOpenProfile}
                          aria-label={`View profile for ${displayName}`}
                          className={`shrink-0 mt-0.5 rounded-full ${
                            canOpenProfile
                              ? 'cursor-pointer hover:opacity-85 studio-smooth'
                              : 'cursor-default'
                          }`}
                        >
                          <MakerAvatar
                            maker={avatarMaker}
                            size="sm"
                            showOnlineDot
                            framed
                          />
                        </button>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline justify-between gap-2">
                            <div className="flex items-center gap-1 min-w-0 flex-wrap">
                              <button
                                type="button"
                                onClick={() => onOpenMaker?.(profileTarget)}
                                disabled={!canOpenProfile}
                                className={`font-semibold text-[13px] leading-tight truncate ${
                                  canOpenProfile
                                    ? 'hover:underline cursor-pointer'
                                    : 'cursor-default'
                                }`}
                              >
                                {displayName}
                              </button>
                              <DisplayBadgeIcon
                                badgeId={commentMaker?.displayBadge}
                                size={13}
                              />
                              {isPostAuthor && (
                                <span
                                  className="text-[11px] font-semibold"
                                  style={{ color: 'var(--studio-accent)' }}
                                >
                                  · Author
                                </span>
                              )}
                            </div>
                            <span
                              className="font-mono-tabular text-[11px] shrink-0"
                              style={{ color: 'var(--studio-ink-muted)' }}
                            >
                              {comment.createdAt}
                            </span>
                          </div>

                          <div
                            className="text-[11px] font-mono-tabular truncate mt-0.5"
                            style={{ color: 'var(--studio-ink-muted)' }}
                          >
                            @{comment.authorHandle}
                            {roleText ? ` · ${roleText}` : ''}
                          </div>

                          {comment.text && (
                            <p className="mt-1 text-[13px] leading-relaxed break-words">
                              {renderInlineTokens(comment.text, onOpenMaker, (tag) => {
                                onSelectTopic?.(tag);
                                onClose();
                              })}
                            </p>
                          )}

                          {comment.stickerUrl && (
                            <div className="mt-1.5 inline-flex">
                              <EmoticonHoverBubble
                                src={comment.stickerUrl}
                                alt="Comment sticker"
                                className="w-16 h-16 object-contain sticker-outline-safe block"
                                wrapperClassName="inline-flex items-center"
                              />
                            </div>
                          )}

                          {comment.imageUrl && (
                            <div className="mt-1.5">
                              <ChatImageAttachment
                                imageUrl={comment.imageUrl}
                                onOpen={setLightboxUrl}
                              />
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Pinned Bottom-Left Like & Save Action Bar (Instagram-style) */}
          <div
            className="px-4 py-2.5 border-t flex items-center justify-between gap-3 shrink-0"
            style={{ borderColor: 'var(--studio-border)' }}
            data-testid="pin-detail-action-bar"
          >
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onToggleLike(pin.id)}
                aria-label={pin.likedByMe ? `Unlike ${pin.title}` : `Like ${pin.title}`}
                data-testid="pin-detail-like-btn"
                className="inline-flex items-center gap-1.5 py-1 px-1.5 -ml-1.5 rounded-lg hover:opacity-75 studio-smooth cursor-pointer"
              >
                <Heart
                  size={20}
                  className={pin.likedByMe ? 'fill-current text-rose-500' : ''}
                />
                <span className="text-xs font-semibold font-mono-tabular">
                  {pin.likes}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const targetBoard = selectedBoardId || boards[0]?.id;
                  if (targetBoard) onToggleSaveToBoard(targetBoard, pin.id);
                }}
                aria-label={isSavedInSelected ? `Saved ${pin.title}` : `Save ${pin.title}`}
                title={isSavedInSelected ? 'Remove from board' : 'Save to board'}
                data-testid="pin-detail-save-btn"
                className="inline-flex items-center justify-center p-1 rounded-lg hover:opacity-75 studio-smooth cursor-pointer"
                style={{
                  color: isSavedInSelected ? 'var(--studio-accent)' : 'var(--studio-ink)',
                }}
              >
                <Bookmark size={20} className={isSavedInSelected ? 'fill-current' : ''} />
              </button>
            </div>

            <div className="flex items-center gap-2 min-w-0">
              {boards.length > 0 && (
                <select
                  aria-label="Select board to save pin"
                  value={selectedBoardId}
                  onChange={(e) => setSelectedBoardId(e.target.value)}
                  className="max-w-[140px] truncate bg-transparent text-[11px] font-medium focus:outline-none cursor-pointer"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  {boards.map((board) => (
                    <option
                      key={board.id}
                      value={board.id}
                      style={{ backgroundColor: 'var(--studio-surface)', color: 'var(--studio-ink)' }}
                    >
                      {board.name}
                    </option>
                  ))}
                </select>
              )}
              <span
                className="text-[11px] font-mono-tabular shrink-0"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                {pin.saves} saves
              </span>
            </div>
          </div>

          {/* Comment Composer */}
          <form
            onSubmit={handleCommentSubmit}
            className="relative p-3.5 border-t space-y-2"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleCommentFileChange}
              className="hidden"
              data-testid="comment-image-input"
            />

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

            {mentionCandidates.length > 0 && !pickerOpen && (
              <div className="absolute bottom-full left-3 right-3 sm:right-auto mb-2 z-20">
                <MentionAutocompletePopover
                  candidates={mentionCandidates}
                  selectedIndex={mentionIndex}
                  onSelect={insertMention}
                />
              </div>
            )}

            {(commentSticker || commentImage) && (
              <div className="flex flex-wrap items-center gap-3">
                {commentImage && (
                  <div
                    className="relative inline-flex items-center p-1 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--studio-surface-muted)',
                      borderColor: 'var(--studio-border)',
                    }}
                  >
                    <img
                      src={commentImage}
                      alt="Attached comment preview"
                      className="w-14 h-14 rounded-lg object-cover block"
                    />
                    <button
                      type="button"
                      onClick={() => setCommentImage(undefined)}
                      aria-label="Remove attached image"
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full flex items-center justify-center bg-black/75 text-white hover:bg-black cursor-pointer"
                    >
                      <X size={11} />
                    </button>
                  </div>
                )}
                {commentSticker && (
                  <div className="relative inline-flex items-center">
                    <img
                      src={commentSticker}
                      alt="Selected sticker"
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 object-contain sticker-outline-safe block"
                    />
                    <button
                      type="button"
                      onClick={() => setCommentSticker(undefined)}
                      aria-label="Remove selected sticker"
                      className="absolute -top-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center bg-black/75 text-white hover:bg-black cursor-pointer"
                    >
                      <X size={10} />
                    </button>
                  </div>
                )}
              </div>
            )}

            {imageError && (
              <p className="text-xs text-red-500">{imageError}</p>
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
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={imageBusy}
                aria-label="Attach image to comment"
                data-testid="comment-attach-image-btn"
                className="p-2 rounded-lg border studio-smooth cursor-pointer shrink-0 disabled:opacity-50"
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundColor: commentImage ? 'var(--studio-surface-muted)' : 'transparent',
                }}
              >
                <ImagePlus size={16} />
              </button>
              <input
                ref={commentInputRef}
                type="text"
                value={commentText}
                onChange={(e) => {
                  setCommentText(e.target.value);
                  setCommentCursor(e.target.selectionStart ?? e.target.value.length);
                }}
                onClick={(e) =>
                  setCommentCursor(e.currentTarget.selectionStart ?? commentText.length)
                }
                onKeyUp={(e) =>
                  setCommentCursor(e.currentTarget.selectionStart ?? commentText.length)
                }
                onKeyDown={handleCommentKeyDown}
                onPaste={handleCommentPaste}
                placeholder="Write a comment, @mention someone, or paste image..."
                aria-label="Write a comment"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm border bg-transparent focus:outline-none"
                style={{ borderColor: 'var(--studio-border)' }}
              />
              <button
                type="submit"
                disabled={imageBusy || (!commentText.trim() && !commentSticker && !commentImage)}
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
      <ChatImageLightbox
        imageUrl={lightboxUrl}
        onClose={() => setLightboxUrl(null)}
      />
    </>
  );
}
