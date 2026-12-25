import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { MakerProfile, StudioStory } from '../types/studio';
import { formatCompactRelativeTime } from '../utils/backendAdapter';
import { getStoryBgGradient } from '../utils/stories';
import { MakerAvatar } from './MakerAvatar';

interface StoryViewerModalProps {
  open: boolean;
  initialAuthorHandle: string | null;
  authorHandlesOrder: string[];
  storiesByHandle: Map<string, StudioStory[]>;
  makersByHandle: Record<string, MakerProfile>;
  currentUser: MakerProfile;
  onClose: () => void;
  onMarkViewed: (storyId: string) => void;
  onDeleteStory: (storyId: string) => void;
  onReplyToStory: (authorHandle: string, replyText: string, story: StudioStory) => void;
  onOpenProfile: (handle: string) => void;
  onOpenComposer: () => void;
}

const SLIDE_DURATION_MS = 6000;

export function StoryViewerModal({
  open,
  initialAuthorHandle,
  authorHandlesOrder,
  storiesByHandle,
  makersByHandle,
  currentUser,
  onClose,
  onMarkViewed,
  onDeleteStory,
  onReplyToStory,
  onOpenProfile,
  onOpenComposer,
}: StoryViewerModalProps) {
  const [authorIndex, setAuthorIndex] = useState(0);
  const [slideIndex, setSlideIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [replySentHint, setReplySentHint] = useState(false);

  const activeAuthors = useMemo(
    () =>
      authorHandlesOrder.filter((h) => {
        const list = storiesByHandle.get(h.toLowerCase());
        return Boolean(list && list.length > 0);
      }),
    [authorHandlesOrder, storiesByHandle]
  );

  useEffect(() => {
    if (!open || !initialAuthorHandle) return;
    const idx = activeAuthors.findIndex(
      (h) => h.toLowerCase() === initialAuthorHandle.toLowerCase()
    );
    setAuthorIndex(idx >= 0 ? idx : 0);
    setSlideIndex(0);
    setProgress(0);
    setPaused(false);
    setReplyText('');
    setReplySentHint(false);
  }, [open, initialAuthorHandle]);

  const currentAuthorHandle = activeAuthors[authorIndex] ?? null;
  const currentAuthorStories = useMemo(
    () =>
      currentAuthorHandle
        ? storiesByHandle.get(currentAuthorHandle.toLowerCase()) ?? []
        : [],
    [currentAuthorHandle, storiesByHandle]
  );

  const currentStory = currentAuthorStories[slideIndex] ?? currentAuthorStories[0] ?? null;

  useEffect(() => {
    if (!open) return;
    if (activeAuthors.length === 0 || !currentStory) {
      onClose();
    }
  }, [open, activeAuthors.length, currentStory, onClose]);

  useEffect(() => {
    if (!open || !currentStory) return;
    onMarkViewed(currentStory.id);
    setProgress(0);
    setReplySentHint(false);
  }, [open, currentStory?.id]);

  const goNext = useCallback(() => {
    if (slideIndex + 1 < currentAuthorStories.length) {
      setSlideIndex((s) => s + 1);
      setProgress(0);
      return;
    }
    if (authorIndex + 1 < activeAuthors.length) {
      setAuthorIndex((a) => a + 1);
      setSlideIndex(0);
      setProgress(0);
      return;
    }
    onClose();
  }, [slideIndex, currentAuthorStories.length, authorIndex, activeAuthors.length, onClose]);

  const goPrev = useCallback(() => {
    if (slideIndex > 0) {
      setSlideIndex((s) => s - 1);
      setProgress(0);
      return;
    }
    if (authorIndex > 0) {
      const prevAuthor = activeAuthors[authorIndex - 1];
      const prevSlides = storiesByHandle.get(prevAuthor.toLowerCase()) ?? [];
      setAuthorIndex((a) => a - 1);
      setSlideIndex(Math.max(0, prevSlides.length - 1));
      setProgress(0);
    } else {
      setProgress(0);
    }
  }, [slideIndex, authorIndex, activeAuthors, storiesByHandle]);

  useEffect(() => {
    if (!open || paused || !currentStory) return;
    const interval = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + 100 / (SLIDE_DURATION_MS / 60);
        if (next >= 100) {
          return 100;
        }
        return next;
      });
    }, 60);
    return () => window.clearInterval(interval);
  }, [open, paused, currentStory?.id]);

  useEffect(() => {
    if (progress >= 100 && !paused) {
      goNext();
    }
  }, [progress, paused, goNext]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, goNext, goPrev]);

  if (!open || !currentStory || !currentAuthorHandle) return null;

  const authorKey = currentAuthorHandle.toLowerCase();
  const isSelf = authorKey === currentUser.handle.trim().toLowerCase();
  const maker = isSelf
    ? currentUser
    : makersByHandle[authorKey] ?? {
        id: currentStory.authorId || authorKey,
        name: currentStory.authorName || currentAuthorHandle,
        handle: currentAuthorHandle,
        avatarColor: '#444',
        avatarInitials: (currentStory.authorName || currentAuthorHandle).slice(0, 2).toUpperCase(),
        role: '',
        bio: '',
        streakDays: 0,
        online: true,
        statusText: '',
        following: true,
      };

  const handleSendReply = (e: FormEvent) => {
    e.preventDefault();
    const clean = replyText.trim();
    if (!clean) return;
    onReplyToStory(maker.handle, clean, currentStory);
    setReplyText('');
    setReplySentHint(true);
    setPaused(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="story-viewer-modal"
      aria-label={`${maker.name}'s story`}
      className="fixed inset-0 z-[85] bg-black/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-6 select-none"
      onClick={onClose}
    >
      {/* Desktop Prev Author Arrow */}
      {authorIndex > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            const prevAuthor = activeAuthors[authorIndex - 1];
            const prevSlides = storiesByHandle.get(prevAuthor.toLowerCase()) ?? [];
            setAuthorIndex((a) => a - 1);
            setSlideIndex(Math.max(0, prevSlides.length - 1));
            setProgress(0);
          }}
          aria-label="Previous friend's story"
          className="hidden sm:flex w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center mr-4 cursor-pointer"
        >
          <ChevronLeft size={20} />
        </button>
      )}

      {/* Centered 9:16 Story Stage */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[390px] aspect-[9/16] max-h-[88vh] rounded-3xl overflow-hidden relative flex flex-col justify-between shadow-2xl border border-white/10"
        style={{ background: getStoryBgGradient(currentStory.bgPreset) }}
      >
        {/* Photo background if present */}
        {currentStory.imageUrl && (
          <img
            src={currentStory.imageUrl}
            alt={currentStory.text || `${maker.name}'s story`}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}

        {/* Scrims for legibility */}
        <div
          className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 via-black/35 to-transparent pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/80 via-black/40 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        {/* Tap Zones (Left = Back, Right = Forward) */}
        <div className="absolute inset-0 z-10 flex">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous slide"
            className="w-[32%] h-full cursor-pointer focus:outline-none"
          />
          <button
            type="button"
            onClick={goNext}
            aria-label="Next slide"
            className="flex-1 h-full cursor-pointer focus:outline-none"
          />
        </div>

        {/* Top Progress Bars & Header */}
        <div className="relative z-20 p-3.5 space-y-2.5">
          <div className="flex items-center gap-1">
            {currentAuthorStories.map((s, idx) => {
              const widthPct =
                idx < slideIndex ? 100 : idx === slideIndex ? progress : 0;
              return (
                <div
                  key={s.id}
                  className="flex-1 h-[3px] rounded-full bg-white/30 overflow-hidden"
                >
                  <div
                    className="h-full bg-white transition-none"
                    style={{ width: `${Math.min(100, Math.max(0, widthPct))}%` }}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProfile(maker.handle);
              }}
              className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
            >
              <MakerAvatar maker={maker} size="md" showListeningRing={false} />
              <div className="min-w-0 text-white">
                <div className="text-xs font-semibold truncate flex items-center gap-1.5">
                  <span className="truncate">{maker.name}</span>
                  <span className="text-white/70 font-normal font-mono-tabular">
                    {formatCompactRelativeTime(new Date(currentStory.createdAtMs).toISOString())}
                  </span>
                </div>
                <div className="text-[11px] text-white/75 truncate">
                  @{maker.handle}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Play story' : 'Pause story'}
                className="w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center cursor-pointer"
              >
                {paused ? <Play size={14} /> : <Pause size={14} />}
              </button>
              {isSelf && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteStory(currentStory.id);
                  }}
                  aria-label="Delete this story"
                  title="Delete story"
                  className="w-8 h-8 rounded-full bg-black/40 hover:bg-[#cf3a3e] text-white flex items-center justify-center cursor-pointer"
                >
                  <Trash2 size={14} />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close story viewer"
                className="w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Center / Caption Overlay Content */}
        <div className="relative z-10 pointer-events-none px-6 flex-1 flex flex-col items-center justify-center text-center gap-3">
          {currentStory.stickerUrl && (
            <img
              src={currentStory.stickerUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="w-24 h-24 object-contain drop-shadow-lg"
            />
          )}
          {currentStory.text && (
            <p
              className={`text-white font-display font-semibold drop-shadow-md break-words max-w-full ${
                currentStory.imageUrl
                  ? 'text-base bg-black/45 backdrop-blur-xs px-4 py-2.5 rounded-2xl mt-auto mb-4'
                  : 'text-xl leading-snug'
              }`}
            >
              {currentStory.text}
            </p>
          )}
        </div>

        {/* Bottom Reply / Action Bar */}
        <div className="relative z-20 p-3.5">
          {isSelf ? (
            <div className="flex items-center justify-between gap-2 text-white/85 text-xs">
              <span className="font-mono-tabular">
                {slideIndex + 1} / {currentAuthorStories.length} · Visible for 24h
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenComposer();
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white font-semibold cursor-pointer"
              >
                <Plus size={13} />
                <span>Add another</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {replySentHint && (
                <div className="text-center text-[11px] font-semibold text-white/90">
                  Sent reply to @{maker.handle}
                </div>
              )}
              <form onSubmit={handleSendReply} className="flex items-center gap-2">
                <input
                  type="text"
                  value={replyText}
                  onFocus={() => setPaused(true)}
                  onBlur={() => setPaused(false)}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply to @${maker.handle}…`}
                  className="flex-1 min-w-0 h-10 px-4 rounded-full bg-black/45 border border-white/25 text-xs text-white placeholder:text-white/60 focus:outline-none focus:border-white/60"
                />
                <button
                  type="button"
                  onClick={() => {
                    onReplyToStory(maker.handle, '❤️', currentStory);
                    setReplySentHint(true);
                  }}
                  aria-label="Send heart reaction"
                  className="w-10 h-10 rounded-full bg-black/45 hover:bg-black/65 border border-white/20 text-base flex items-center justify-center cursor-pointer shrink-0"
                >
                  ❤️
                </button>
                {replyText.trim() && (
                  <button
                    type="submit"
                    aria-label="Send reply"
                    className="w-10 h-10 rounded-full text-white flex items-center justify-center cursor-pointer shrink-0"
                    style={{ backgroundColor: 'var(--studio-accent)' }}
                  >
                    <Send size={14} />
                  </button>
                )}
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Desktop Next Author Arrow */}
      {authorIndex + 1 < activeAuthors.length && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setAuthorIndex((a) => a + 1);
            setSlideIndex(0);
            setProgress(0);
          }}
          aria-label="Next friend's story"
          className="hidden sm:flex w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center ml-4 cursor-pointer"
        >
          <ChevronRight size={20} />
        </button>
      )}
    </div>
  );
}
