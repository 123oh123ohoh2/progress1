import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import {
  STICKER_CATEGORIES,
  STUDIO_STICKERS,
  type StickerCategory,
  type StudioSticker,
} from '../data/stickers';
import { filterStickers } from '../utils/studioLogic';

interface StickerPickerProps {
  onSelect: (sticker: StudioSticker) => void;
  onClose?: () => void;
  selectedUrl?: string;
  compact?: boolean;
  title?: string;
}

export function StickerPicker({
  onSelect,
  onClose,
  selectedUrl,
  compact = false,
  title = 'Stickers',
}: StickerPickerProps) {
  const [category, setCategory] = useState<StickerCategory>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(
    () => filterStickers(STUDIO_STICKERS, category, query),
    [category, query]
  );

  return (
    <div
      className="rounded-2xl border shadow-xl overflow-hidden flex flex-col animate-modal-enter"
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
        color: 'var(--studio-ink)',
      }}
    >
      {/* Header + Search */}
      <div
        className="p-3 border-b space-y-2.5"
        style={{ borderColor: 'var(--studio-border)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-display text-xs font-bold tracking-tight">
            {title} · <span className="font-mono-tabular opacity-65">{filtered.length}</span>
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sticker picker"
              className="p-1 rounded-lg hover:opacity-75 cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div
          className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border"
          style={{
            backgroundColor: 'var(--studio-surface-muted)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <Search size={13} style={{ color: 'var(--studio-ink-muted)' }} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search shark, coffee, laptop..."
            aria-label="Search stickers"
            className="w-full min-w-0 bg-transparent text-xs focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {STICKER_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className="px-2 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 studio-smooth cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--studio-ink)' : 'transparent',
                  color: active ? 'var(--studio-surface)' : 'var(--studio-ink-muted)',
                }}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sticker Grid */}
      <div
        className={`overflow-y-auto studio-scrollbar p-2.5 ${
          compact ? 'max-h-56' : 'max-h-64'
        }`}
      >
        {filtered.length === 0 ? (
          <p className="text-xs text-center py-8" style={{ color: 'var(--studio-ink-muted)' }}>
            No stickers match “{query}”.
          </p>
        ) : (
          <div className="grid grid-cols-5 gap-2">
            {filtered.map((sticker) => {
              const isSelected = selectedUrl === sticker.url;
              return (
                <button
                  key={sticker.id}
                  type="button"
                  onClick={() => onSelect(sticker)}
                  aria-label={`Select sticker ${sticker.label}`}
                  title={sticker.label}
                  className="aspect-square rounded-xl border p-1.5 flex items-center justify-center studio-smooth hover:scale-105 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--studio-sticker-bg)',
                    borderColor: isSelected
                      ? 'var(--studio-accent)'
                      : 'var(--studio-border)',
                    boxShadow: isSelected
                      ? '0 0 0 2px var(--studio-accent)'
                      : undefined,
                  }}
                >
                  <img
                    src={sticker.url}
                    alt={sticker.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                    loading="lazy"
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
