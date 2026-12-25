import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Sparkles, Trash2, X } from 'lucide-react';
import { STUDIO_STICKERS } from '../data/stickers';
import type { StoryBgPreset } from '../types/studio';
import { STORY_BG_PRESETS, getStoryBgGradient } from '../utils/stories';

interface StoryComposerModalProps {
  open: boolean;
  onClose: () => void;
  onPublish: (payload: {
    imageUrl?: string;
    text?: string;
    stickerUrl?: string;
    bgPreset: StoryBgPreset;
  }) => Promise<void> | void;
}

function compressStoryImage(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (!result) {
        resolve(null);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 1080;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL('image/jpeg', 0.84));
        } catch {
          resolve(result);
        }
      };
      img.onerror = () => resolve(result);
      img.src = result;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

export function StoryComposerModal({
  open,
  onClose,
  onPublish,
}: StoryComposerModalProps) {
  const [imageUrl, setImageUrl] = useState<string>('');
  const [text, setText] = useState('');
  const [stickerUrl, setStickerUrl] = useState<string>('');
  const [bgPreset, setBgPreset] = useState<StoryBgPreset>('sunset');
  const [showStickers, setShowStickers] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const compressed = await compressStoryImage(file);
    if (compressed) {
      setImageUrl(compressed);
      setError('');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const cleanText = text.trim();
    if (!imageUrl && !cleanText && !stickerUrl) {
      setError('Add a photo, caption, or sticker for your story.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await onPublish({
        ...(imageUrl ? { imageUrl } : {}),
        ...(cleanText ? { text: cleanText } : {}),
        ...(stickerUrl ? { stickerUrl } : {}),
        bgPreset,
      });
      setImageUrl('');
      setText('');
      setStickerUrl('');
      setShowStickers(false);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      data-testid="story-composer-modal"
      aria-label="Create a story"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[92vh] overflow-y-auto studio-scrollbar rounded-3xl border shadow-2xl animate-modal-enter"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-ink)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--studio-border)' }}
        >
          <div>
            <h2 className="font-display text-base font-bold">Add Story</h2>
            <p className="text-[11px]" style={{ color: 'var(--studio-ink-muted)' }}>
              Visible to you and your friends for 24 hours
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-xl hover:opacity-75 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Live 9:14 Portrait Story Preview */}
          <div
            className="mx-auto w-52 aspect-[9/14] rounded-2xl overflow-hidden relative flex flex-col items-center justify-center p-4 text-center shadow-inner select-none"
            style={{ background: getStoryBgGradient(bgPreset) }}
          >
            {imageUrl && (
              <>
                <img
                  src={imageUrl}
                  alt="Story preview"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-black/25 pointer-events-none"
                  aria-hidden="true"
                />
              </>
            )}

            <div className="relative z-10 flex flex-col items-center justify-center gap-2.5 max-w-full">
              {stickerUrl && (
                <img
                  src={stickerUrl}
                  alt="Story sticker"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 object-contain drop-shadow-md"
                />
              )}
              {text.trim() ? (
                <p className="text-white font-display font-semibold text-sm leading-snug drop-shadow-sm break-words max-w-full">
                  {text.trim()}
                </p>
              ) : (
                !imageUrl &&
                !stickerUrl && (
                  <p className="text-white/65 text-xs">
                    Preview updates as you type or upload
                  </p>
                )
              )}
            </div>

            {imageUrl && (
              <button
                type="button"
                onClick={() => setImageUrl('')}
                aria-label="Remove uploaded photo"
                className="absolute top-2 right-2 z-20 p-1.5 rounded-full bg-black/65 text-white hover:bg-black/85 cursor-pointer"
              >
                <Trash2 size={12} />
              </button>
            )}
          </div>

          {/* Caption input */}
          <div>
            <textarea
              rows={2}
              maxLength={260}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write a quick update for your friends..."
              data-testid="story-caption-input"
              className="w-full px-3.5 py-2.5 rounded-xl border text-sm resize-none focus:outline-none"
              style={{
                backgroundColor: 'var(--studio-surface-muted)',
                borderColor: 'var(--studio-border)',
                color: 'var(--studio-ink)',
              }}
            />
          </div>

          {/* Quick Media & Background Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <label
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer studio-smooth hover:opacity-85"
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundColor: 'var(--studio-surface-muted)',
                }}
              >
                <ImagePlus size={13} />
                <span>{imageUrl ? 'Change photo' : 'Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    void handleFileChange(e);
                  }}
                  className="sr-only"
                />
              </label>

              <button
                type="button"
                onClick={() => setShowStickers((s) => !s)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer studio-smooth hover:opacity-85"
                style={{
                  borderColor: stickerUrl || showStickers ? 'var(--studio-accent)' : 'var(--studio-border)',
                  backgroundColor: 'var(--studio-surface-muted)',
                }}
              >
                <Sparkles size={13} />
                <span>Sticker</span>
              </button>
            </div>

            {/* Background gradient swatches */}
            <div className="flex items-center gap-1.5" aria-label="Story background style">
              {STORY_BG_PRESETS.map((preset) => {
                const selected = bgPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setBgPreset(preset.id)}
                    aria-label={preset.label}
                    title={preset.label}
                    className="w-6 h-6 rounded-full cursor-pointer transition-transform duration-150"
                    style={{
                      background: preset.gradient,
                      transform: selected ? 'scale(1.15)' : 'scale(1)',
                      boxShadow: selected
                        ? '0 0 0 2px var(--studio-surface), 0 0 0 4px var(--studio-ink)'
                        : 'none',
                    }}
                  />
                );
              })}
            </div>
          </div>

          {showStickers && (
            <div
              className="p-2.5 rounded-2xl border flex items-center gap-2 overflow-x-auto no-scrollbar"
              style={{
                backgroundColor: 'var(--studio-surface-muted)',
                borderColor: 'var(--studio-border)',
              }}
            >
              {stickerUrl && (
                <button
                  type="button"
                  onClick={() => setStickerUrl('')}
                  className="px-2 py-1 rounded-lg text-[11px] font-medium border shrink-0 cursor-pointer"
                  style={{ borderColor: 'var(--studio-border)' }}
                >
                  None
                </button>
              )}
              {STUDIO_STICKERS.slice(0, 12).map((sticker) => {
                const active = stickerUrl === sticker.url;
                return (
                  <button
                    key={sticker.id}
                    type="button"
                    onClick={() => setStickerUrl(active ? '' : sticker.url)}
                    title={sticker.label}
                    className="w-10 h-10 rounded-xl p-1 shrink-0 cursor-pointer border"
                    style={{
                      borderColor: active ? 'var(--studio-accent)' : 'transparent',
                      backgroundColor: active ? 'var(--studio-surface)' : 'transparent',
                    }}
                  >
                    <img
                      src={sticker.url}
                      alt={sticker.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </button>
                );
              })}
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-red-500">{error}</p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer studio-smooth"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              data-testid="publish-story-btn"
              className="px-5 py-2 rounded-xl text-xs font-semibold cursor-pointer studio-smooth disabled:opacity-60"
              style={{
                backgroundColor: 'var(--studio-accent)',
                color: 'var(--studio-accent-ink)',
              }}
            >
              {submitting ? 'Sharing…' : 'Share to Story'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
