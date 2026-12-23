import { useEffect, useState, type FormEvent } from 'react';
import { Clock, SmilePlus, Trash2, X } from 'lucide-react';
import type { CustomMoodStatus, MakerProfile } from '../types/studio';
import {
  computeMoodExpiresAt,
  formatMoodExpiryRemaining,
  MAX_MOOD_TEXT_LENGTH,
  MOOD_DURATION_OPTIONS,
  MOOD_PRESETS,
  type MoodDurationId,
} from '../utils/moodStatus';
import { MakerAvatar } from './MakerAvatar';
import { StickerPicker } from './StickerPicker';

interface MoodStatusPickerProps {
  currentMood?: CustomMoodStatus | null;
  maker?: MakerProfile;
  onSave: (mood: { text: string; stickerUrl?: string; expiresAt?: number | null } | null) => void;
  onClose: () => void;
}

export function MoodStatusPicker({
  currentMood,
  maker,
  onSave,
  onClose,
}: MoodStatusPickerProps) {
  const [text, setText] = useState(currentMood?.text || '');
  const [stickerUrl, setStickerUrl] = useState<string | undefined>(
    currentMood?.stickerUrl
  );
  const [duration, setDuration] = useState<MoodDurationId>('today');
  const [fullPickerOpen, setFullPickerOpen] = useState(false);

  useEffect(() => {
    setText(currentMood?.text || '');
    setStickerUrl(currentMood?.stickerUrl);
  }, [currentMood]);

  const remainingLabel = formatMoodExpiryRemaining(currentMood?.expiresAt);
  const trimmedPreview = text.trim();
  const hasDraft = Boolean(trimmedPreview || stickerUrl);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!trimmedPreview && !stickerUrl) {
      onSave(null);
      onClose();
      return;
    }
    onSave({
      text: trimmedPreview,
      stickerUrl,
      expiresAt: computeMoodExpiresAt(duration),
    });
    onClose();
  };

  return (
    <div
      className="w-full max-w-md rounded-2xl border shadow-xl overflow-hidden animate-modal-enter"
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
        color: 'var(--studio-ink)',
      }}
    >
      {/* Header */}
      <div
        className="px-4 py-3 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: 'var(--studio-surface-muted)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display text-sm font-bold truncate">
            Set Custom Status
          </span>
          {remainingLabel && (
            <span
              className="text-[11px] font-mono-tabular shrink-0"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              · {remainingLabel}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close status mood picker"
          className="p-1 rounded-lg hover:opacity-75 cursor-pointer"
        >
          <X size={15} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-4 space-y-4">
        {/* Discord-style live status preview card */}
        {maker && (
          <div
            className="p-3 rounded-xl border flex items-center gap-3"
            style={{
              backgroundColor: 'var(--studio-surface-muted)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <MakerAvatar maker={maker} size="md" showOnlineDot />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold truncate">{maker.name}</span>
                <span
                  className="text-[11px] font-mono-tabular truncate"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  @{maker.handle}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1.5 min-w-0">
                {stickerUrl && (
                  <img
                    src={stickerUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-4 h-4 object-contain shrink-0"
                  />
                )}
                <span
                  className="text-xs truncate"
                  style={{
                    color: hasDraft ? 'var(--studio-ink)' : 'var(--studio-ink-muted)',
                    fontWeight: hasDraft ? 500 : 400,
                  }}
                >
                  {trimmedPreview || (stickerUrl ? 'Mood sticker set' : "What's going on?")}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Unified input bar with inline emoji-add icon only */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <label htmlFor="custom-status-input">Status</label>
            <span
              className="font-mono-tabular font-normal"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              {text.length}/{MAX_MOOD_TEXT_LENGTH}
            </span>
          </div>

          <div
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border focus-within:ring-1"
            style={{
              backgroundColor: 'var(--studio-surface-muted)',
              borderColor: fullPickerOpen ? 'var(--studio-accent)' : 'var(--studio-border)',
            }}
          >
            <input
              id="custom-status-input"
              type="text"
              value={text}
              maxLength={MAX_MOOD_TEXT_LENGTH}
              onChange={(e) => setText(e.target.value)}
              placeholder="What's going on?"
              aria-label="Custom status text"
              autoFocus
              className="flex-1 min-w-0 text-sm bg-transparent focus:outline-none"
            />
            {hasDraft && (
              <button
                type="button"
                onClick={() => {
                  setText('');
                  setStickerUrl(undefined);
                }}
                aria-label="Clear draft status"
                title="Clear"
                className="p-1 rounded-lg opacity-60 hover:opacity-100 cursor-pointer shrink-0"
              >
                <X size={13} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setFullPickerOpen((v) => !v)}
              title="Add sticker"
              aria-label="Add sticker"
              className="p-1.5 rounded-lg studio-smooth cursor-pointer shrink-0 hover:opacity-80"
              style={{
                color: fullPickerOpen || stickerUrl
                  ? 'var(--studio-accent)'
                  : 'var(--studio-ink-muted)',
              }}
            >
              <SmilePlus size={17} />
            </button>
          </div>
        </div>

        {fullPickerOpen && (
          <StickerPicker
            compact
            selectedUrl={stickerUrl}
            onClose={() => setFullPickerOpen(false)}
            onSelect={(sticker) => {
              setStickerUrl(sticker.url);
              setFullPickerOpen(false);
            }}
          />
        )}

        {/* Quick moods */}
        <div className="space-y-1.5">
          <div
            className="text-[11px] font-semibold"
            style={{ color: 'var(--studio-ink-muted)' }}
          >
            Quick presets
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {MOOD_PRESETS.map((preset) => {
              const selected =
                trimmedPreview.toLowerCase() === preset.text.toLowerCase() &&
                stickerUrl === preset.stickerUrl;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setText(preset.text);
                    setStickerUrl(preset.stickerUrl);
                  }}
                  className="px-2.5 py-1.5 rounded-xl border flex items-center gap-2 text-left text-xs studio-smooth cursor-pointer hover:opacity-90"
                  style={{
                    borderColor: selected ? 'var(--studio-accent)' : 'var(--studio-border)',
                    backgroundColor: selected
                      ? 'var(--studio-surface-muted)'
                      : 'transparent',
                  }}
                >
                  <img
                    src={preset.stickerUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-4 h-4 object-contain shrink-0"
                  />
                  <span className="truncate font-medium">{preset.text}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Clear after */}
        <div className="space-y-1.5">
          <div
            className="text-[11px] font-semibold flex items-center gap-1.5"
            style={{ color: 'var(--studio-ink-muted)' }}
          >
            <Clock size={11} />
            <span>Clear after</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {MOOD_DURATION_OPTIONS.map((opt) => {
              const active = duration === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDuration(opt.id)}
                  className="px-2 py-1.5 rounded-xl border text-[11px] font-medium text-center studio-smooth cursor-pointer truncate"
                  style={{
                    borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                    backgroundColor: active ? 'var(--studio-surface-muted)' : 'transparent',
                    color: active ? 'var(--studio-ink)' : 'var(--studio-ink-muted)',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-between gap-2 pt-2 border-t"
          style={{ borderColor: 'var(--studio-border)' }}
        >
          {currentMood ? (
            <button
              type="button"
              onClick={() => {
                onSave(null);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-medium cursor-pointer hover:text-red-500 studio-smooth"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              <Trash2 size={12} />
              <span>Clear status</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer studio-smooth"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-xl text-xs font-semibold cursor-pointer studio-smooth"
              style={{
                backgroundColor: 'var(--studio-accent)',
                color: 'var(--studio-accent-ink)',
              }}
            >
              Save
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export function MoodStatusModal({
  open,
  currentMood,
  maker,
  onSave,
  onClose,
}: MoodStatusPickerProps & { open: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Set custom status mood"
    >
      <div className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <MoodStatusPicker
          currentMood={currentMood}
          maker={maker}
          onSave={onSave}
          onClose={onClose}
        />
      </div>
    </div>
  );
}
