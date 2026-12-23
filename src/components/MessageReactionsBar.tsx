import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, SmilePlus } from 'lucide-react';
import { STUDIO_STICKERS } from '../data/stickers';
import {
  getStickerTokenId,
  resolveReactionEmoticon,
} from '../utils/backendAdapter';
import { EmoticonHoverBubble } from './EmoticonHoverBubble';

export const QUICK_REACTION_EMOJIS = ['🔥', '❤️', '😂', '👏', '✨', '👀'] as const;

interface PopoverCoords {
  left: number;
  top: number;
  placeBelow: boolean;
}

export function MessageReactionPickerButton({
  onSelectReaction,
  className = '',
}: {
  onSelectReaction: (reactionKey: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const filteredStickers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return STUDIO_STICKERS;
    return STUDIO_STICKERS.filter(
      (s) =>
        s.label.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        s.keywords.some((k) => k.toLowerCase().includes(q))
    );
  }, [query]);

  const computeCoords = useCallback(() => {
    const el = buttonRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = 264;
    const popH = 276;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const center = rect.left + rect.width / 2;
    const left = Math.max(12, Math.min(vw - popW - 12, center - popW / 2));
    const placeBelow = rect.top < popH + 16 && vh - rect.bottom > popH + 16;
    const top = placeBelow ? rect.bottom + 6 : rect.top - 6;
    setCoords({ left, top, placeBelow });
  }, []);

  useEffect(() => {
    if (!open) return;
    computeCoords();

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (buttonRef.current?.contains(target) || popoverRef.current?.contains(target))
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onReposition = () => computeCoords();

    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open, computeCoords]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setQuery('');
          setOpen((prev) => !prev);
        }}
        aria-label="Add emoticon reaction"
        aria-expanded={open}
        title="React with emoticon or emoji"
        className={`p-1.5 rounded-full cursor-pointer studio-smooth shrink-0 ${className}`}
        style={{
          color: 'var(--studio-ink-muted)',
          backgroundColor: 'var(--studio-surface-muted)',
        }}
      >
        <SmilePlus size={12} />
      </button>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Message reaction picker"
            onClick={(e) => e.stopPropagation()}
            className="fixed z-[160] w-[264px] rounded-2xl border shadow-xl overflow-hidden animate-modal-enter"
            style={{
              left: `${coords.left}px`,
              top: `${coords.top}px`,
              transform: coords.placeBelow ? 'translateY(0)' : 'translateY(-100%)',
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-ink)',
            }}
          >
            {/* Quick emoji strip */}
            <div
              className="px-2.5 py-2 border-b flex items-center justify-between gap-1"
              style={{
                borderColor: 'var(--studio-border)',
                backgroundColor: 'var(--studio-surface-muted)',
              }}
            >
              {QUICK_REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onSelectReaction(emoji);
                    setOpen(false);
                  }}
                  aria-label={`React with ${emoji}`}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-base hover:scale-110 studio-smooth cursor-pointer"
                  style={{ backgroundColor: 'var(--studio-surface)' }}
                >
                  {emoji}
                </button>
              ))}
            </div>

            {/* Emoticon search */}
            <div
              className="px-2.5 py-1.5 border-b flex items-center gap-1.5"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              <Search size={12} style={{ color: 'var(--studio-ink-muted)' }} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search emoticons..."
                aria-label="Search reaction emoticons"
                className="w-full min-w-0 bg-transparent text-xs focus:outline-none"
              />
            </div>

            {/* Custom studio emoticons grid */}
            <div className="p-2 max-h-44 overflow-y-auto studio-scrollbar">
              {filteredStickers.length === 0 ? (
                <p
                  className="text-[11px] text-center py-5"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  No matching emoticons.
                </p>
              ) : (
                <div className="grid grid-cols-5 gap-1.5">
                  {filteredStickers.map((sticker) => {
                    const token = `:${getStickerTokenId(sticker.id)}:`;
                    return (
                      <button
                        key={sticker.id}
                        type="button"
                        onClick={() => {
                          onSelectReaction(token);
                          setOpen(false);
                        }}
                        title={`${sticker.label} (${token})`}
                        aria-label={`React with ${sticker.label}`}
                        className="aspect-square rounded-xl p-1 flex items-center justify-center hover:scale-105 studio-smooth cursor-pointer"
                        style={{ backgroundColor: 'var(--studio-surface-muted)' }}
                      >
                        <img
                          src={sticker.url}
                          alt={sticker.label}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 object-contain"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

export function MessageReactionsRow({
  reactions,
  onToggleReaction,
  alignRight = false,
  className = '',
}: {
  reactions?: { emoji: string; count: number; reacted: boolean }[];
  onToggleReaction: (reactionKey: string) => void;
  alignRight?: boolean;
  className?: string;
}) {
  if (!reactions || reactions.length === 0) return null;

  return (
    <div
      className={`mt-1 flex flex-wrap items-center gap-1 ${
        alignRight ? 'justify-end' : 'justify-start'
      } ${className}`}
    >
      {reactions.map((r) => {
        const resolved = resolveReactionEmoticon(r.emoji);
        return (
          <button
            key={r.emoji}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleReaction(r.emoji);
            }}
            aria-label={`Toggle reaction ${resolved.label} (${r.count})`}
            aria-pressed={r.reacted}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-mono-tabular studio-smooth cursor-pointer"
            style={{
              borderColor: r.reacted
                ? 'var(--studio-accent)'
                : 'var(--studio-border)',
              backgroundColor: r.reacted
                ? 'var(--studio-surface-muted)'
                : 'var(--studio-surface)',
            }}
          >
            {resolved.isEmoticon && resolved.url ? (
              <EmoticonHoverBubble
                src={resolved.url}
                token={resolved.token}
                alt={resolved.label}
                className="w-4 h-4 object-contain block"
                wrapperClassName="inline-flex items-center"
              />
            ) : (
              <span>{r.emoji}</span>
            )}
            <span>{r.count}</span>
          </button>
        );
      })}
    </div>
  );
}
