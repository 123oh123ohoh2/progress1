import { Heart, MessageCircle, Plus, X } from 'lucide-react';
import { DAILY_PROMPT_MASCOT } from '../data/stickers';
import type { MakerProfile, ProgressPin } from '../types/studio';
import { MakerAvatar } from './MakerAvatar';
import { DisplayBadgeIcon } from './UserBadges';

interface DailyPromptThreadModalProps {
  open: boolean;
  question: string;
  dateLabel: string;
  answers: ProgressPin[];
  makersById: Record<string, MakerProfile>;
  onClose: () => void;
  onAddAnswer: () => void;
  onOpenPin: (pinId: string) => void;
  onToggleLike: (pinId: string) => void;
  onOpenMaker: (makerId: string) => void;
  onSelectTopic?: (tag: string) => void;
}

export function DailyPromptThreadModal({
  open,
  question,
  dateLabel,
  answers,
  makersById,
  onClose,
  onAddAnswer,
  onOpenPin,
  onToggleLike,
  onOpenMaker,
  onSelectTopic,
}: DailyPromptThreadModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-prompt-thread-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden animate-modal-enter"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-ink)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-5 py-4 border-b flex items-start justify-between gap-3"
          style={{ borderColor: 'var(--studio-border)' }}
        >
          <div className="flex items-start gap-3 min-w-0">
            <img
              src={DAILY_PROMPT_MASCOT}
              alt="Daily Q&A companion"
              referrerPolicy="no-referrer"
              className="w-10 h-10 object-contain shrink-0 sticker-outline-safe hidden sm:block"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-mono-tabular">
                <span className="font-semibold" style={{ color: 'var(--studio-accent)' }}>
                  {dateLabel}
                </span>
                <span aria-hidden="true" style={{ color: 'var(--studio-ink-muted)' }}>
                  ·
                </span>
                <span style={{ color: 'var(--studio-ink-muted)' }}>
                  {answers.length} {answers.length === 1 ? 'answer' : 'answers'}
                </span>
              </div>
              <h2
                id="daily-prompt-thread-title"
                className="font-display text-lg font-bold tracking-tight leading-snug mt-0.5"
              >
                {question}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close daily prompt thread"
            className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Shared Thread Answers */}
        <div className="flex-1 overflow-y-auto studio-scrollbar divide-y" style={{ borderColor: 'var(--studio-border)' }}>
          {answers.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="font-display text-base font-semibold">
                No answers logged for this prompt yet
              </p>
              <p className="text-xs max-w-sm mx-auto leading-relaxed" style={{ color: 'var(--studio-ink-muted)' }}>
                Start the thread by sharing what you shipped, fixed, or learned today.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onAddAnswer();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--studio-accent)',
                  color: 'var(--studio-accent-ink)',
                }}
              >
                <Plus size={14} />
                <span>Log first answer</span>
              </button>
            </div>
          ) : (
            answers.map((pin) => {
              const author = makersById[pin.authorId];
              const displayName = author?.name || pin.authorId;
              const handle = author?.handle || pin.authorId;
              return (
                <article
                  key={pin.id}
                  className="p-4 sm:px-5 space-y-2.5 hover:bg-black/[0.015] dark:hover:bg-white/[0.02] transition-colors"
                  style={{ borderColor: 'var(--studio-border)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenMaker(author?.id ?? pin.authorId);
                      }}
                      className="inline-flex items-center gap-2 min-w-0 text-left hover:opacity-80 cursor-pointer"
                    >
                      <MakerAvatar maker={author} size="sm" showOnlineDot />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-xs font-semibold truncate">
                          <span className="truncate">{displayName}</span>
                          <DisplayBadgeIcon badgeId={author?.displayBadge} size={13} />
                        </div>
                        <div
                          className="text-[11px] font-mono-tabular truncate"
                          style={{ color: 'var(--studio-ink-muted)' }}
                        >
                          @{handle} · {pin.createdAt}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPin(pin.id);
                      }}
                      className="text-xs font-medium hover:underline cursor-pointer shrink-0"
                      style={{ color: 'var(--studio-accent)' }}
                    >
                      Open pin
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPin(pin.id);
                    }}
                    className="block w-full text-left cursor-pointer space-y-1"
                  >
                    <h3 className="font-display text-sm font-semibold leading-snug">
                      {pin.title}
                    </h3>
                    {pin.note && pin.note !== pin.title && (
                      <p
                        className="text-xs leading-relaxed line-clamp-3"
                        style={{ color: 'var(--studio-ink-muted)' }}
                      >
                        {pin.note}
                      </p>
                    )}
                  </button>

                  {pin.imageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPin(pin.id);
                      }}
                      className="block w-full max-w-xs rounded-xl overflow-hidden border cursor-pointer"
                      style={{ borderColor: 'var(--studio-border)' }}
                    >
                      <img
                        src={pin.imageUrl}
                        alt={pin.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-36 object-cover block"
                      />
                    </button>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                    <div className="flex items-center gap-3 font-mono-tabular">
                      <button
                        type="button"
                        onClick={() => onToggleLike(pin.id)}
                        className="inline-flex items-center gap-1 hover:opacity-80 cursor-pointer"
                        style={{ color: pin.likedByMe ? '#f43f5e' : 'var(--studio-ink-muted)' }}
                      >
                        <Heart size={13} className={pin.likedByMe ? 'fill-current' : ''} />
                        <span>{pin.likes}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenPin(pin.id);
                        }}
                        className="inline-flex items-center gap-1 hover:opacity-80 cursor-pointer"
                        style={{ color: 'var(--studio-ink-muted)' }}
                      >
                        <MessageCircle size={13} />
                        <span>{pin.comments.length}</span>
                      </button>
                    </div>

                    {pin.tags.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tabular">
                        {pin.tags.slice(0, 4).map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => {
                              onSelectTopic?.(tag);
                              onClose();
                            }}
                            className="hover:underline cursor-pointer"
                            style={{ color: 'var(--studio-ink-muted)' }}
                          >
                            #{tag}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Footer CTA */}
        <div
          className="px-5 py-3 border-t flex items-center justify-between gap-3"
          style={{
            borderColor: 'var(--studio-border)',
            backgroundColor: 'var(--studio-surface-muted)',
          }}
        >
          <span className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
            Answers appear here and in the Explore feed.
          </span>
          <button
            type="button"
            onClick={() => {
              onClose();
              onAddAnswer();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold studio-smooth cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: 'var(--studio-accent)',
              color: 'var(--studio-accent-ink)',
            }}
          >
            <Plus size={14} />
            <span>Add your answer</span>
          </button>
        </div>
      </div>
    </div>
  );
}
