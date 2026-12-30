import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { ImagePlus, MessageSquareText, X } from 'lucide-react';
import { STUDIO_STICKERS } from '../data/stickers';
import type { MakerProfile, ProgressPin, SpecimenVariant } from '../types/studio';
import { getActiveMentionQuery } from '../utils/backendAdapter';
import { normalizeTopicTag } from '../utils/listWindowing';
import { MentionAutocompletePopover } from './ChatMessageMedia';
import { StickerPicker } from './StickerPicker';

interface ComposePinModalProps {
  open: boolean;
  makers?: MakerProfile[];
  promptQuestion?: string | null;
  onClose: () => void;
  onCreatePin: (pinData: {
    title: string;
    note: string;
    category: ProgressPin['category'];
    aspectRatio: ProgressPin['aspectRatio'];
    visualType: ProgressPin['visualType'];
    imageUrl?: string;
    extraImages?: string[];
    stickerUrl?: string;
    specimenVariant?: SpecimenVariant;
    tags: string[];
  }) => Promise<void> | void;
}

const SPECIMEN_OPTIONS: { id: SpecimenVariant; label: string }[] = [
  { id: 'waveform', label: 'Motion Curve' },
  { id: 'grid-study', label: 'Grid Study' },
  { id: 'palette', label: 'Color Tokens' },
  { id: 'shader-field', label: 'Contour Field' },
  { id: 'pcb-trace', label: 'Circuit Trace' },
  { id: 'type-note', label: 'Editorial Note' },
];

export function ComposePinModal({
  open,
  makers = [],
  promptQuestion = null,
  onClose,
  onCreatePin,
}: ComposePinModalProps) {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState<ProgressPin['category']>('development');
  const [aspectRatio, setAspectRatio] = useState<ProgressPin['aspectRatio']>('4/3');
  const [visualType, setVisualType] = useState<ProgressPin['visualType']>('specimen');
  const [specimenVariant, setSpecimenVariant] = useState<SpecimenVariant>('type-note');
  const [selectedStickerUrl, setSelectedStickerUrl] = useState<string>(
    STUDIO_STICKERS[0].url
  );
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const [tagsRaw, setTagsRaw] = useState('build-log, ui');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [noteCursor, setNoteCursor] = useState<number>(0);
  const [mentionIndex, setMentionIndex] = useState(0);
  const noteInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    if (promptQuestion) {
      setTagsRaw('daily-prompt, build-log');
    } else {
      setTagsRaw('build-log, ui');
    }
    setError('');
  }, [open, promptQuestion]);

  const activeMention = useMemo(
    () => getActiveMentionQuery(note, noteCursor),
    [note, noteCursor]
  );

  const mentionCandidates = useMemo(() => {
    if (!activeMention || makers.length === 0) return [];
    const q = activeMention.query.toLowerCase();
    return makers
      .filter(
        (m) =>
          m.handle.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [activeMention, makers]);

  useEffect(() => {
    setMentionIndex(0);
  }, [activeMention?.query]);

  if (!open) return null;

  const insertMention = (maker: MakerProfile) => {
    if (!activeMention) return;
    const before = note.slice(0, activeMention.startIndex);
    const after = note.slice(activeMention.endIndex);
    const insertion = `@${maker.handle} `;
    const nextNote = `${before}${insertion}${after}`;
    const nextPos = before.length + insertion.length;
    setNote(nextNote);
    setNoteCursor(nextPos);
    setMentionIndex(0);
    window.requestAnimationFrame(() => {
      if (noteInputRef.current) {
        noteInputRef.current.focus();
        noteInputRef.current.setSelectionRange(nextPos, nextPos);
      }
    });
  };

  const handleNoteKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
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
      setNoteCursor(0);
    }
  };

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 6);
    if (files.length === 0) return;
    e.target.value = '';

    Promise.all(
      files.map(
        (file) =>
          new Promise<string | null>((resolve) => {
            const reader = new FileReader();
            reader.onload = () =>
              resolve(typeof reader.result === 'string' ? reader.result : null);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          })
      )
    ).then((results) => {
      const valid = results.filter((u): u is string => Boolean(u));
      if (valid.length === 0) return;
      setUploadedImages((prev) => [...prev, ...valid].slice(0, 6));
      setVisualType('image');
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const cleanTitle = title.trim();
    const cleanNote = note.trim();
    if (!cleanTitle || !cleanNote) {
      setError('Please enter both a headline and a short build note.');
      return;
    }

    const parsedTags = tagsRaw
      .split(',')
      .map((t) => normalizeTopicTag(t))
      .filter(Boolean);
    if (promptQuestion && !parsedTags.includes('daily-prompt')) {
      parsedTags.unshift('daily-prompt');
    }
    const finalTags = Array.from(
      new Set(parsedTags.length > 0 ? parsedTags : [category])
    );

    // Ensure non-category topic tags remain discoverable on live backend posts too
    const extraHashTags = finalTags
      .filter(
        (t) =>
          t !== category &&
          !new RegExp(`#${t}\\b`, 'i').test(`${cleanTitle} ${cleanNote}`)
      )
      .slice(0, 4);
    const enrichedNote =
      extraHashTags.length > 0
        ? `${cleanNote}\n\n${extraHashTags.map((t) => `#${t}`).join(' ')}`
        : cleanNote;

    const resolvedType: ProgressPin['visualType'] =
      visualType === 'image' && uploadedImages.length > 0
        ? 'image'
        : visualType === 'sticker'
        ? 'sticker'
        : 'specimen';

    setSubmitting(true);
    try {
      await onCreatePin({
        title: cleanTitle,
        note: enrichedNote,
        category,
        aspectRatio,
        visualType: resolvedType,
        imageUrl: resolvedType === 'image' ? uploadedImages[0] : undefined,
        extraImages:
          resolvedType === 'image' && uploadedImages.length > 1
            ? uploadedImages.slice(1)
            : undefined,
        stickerUrl: resolvedType === 'sticker' ? selectedStickerUrl : undefined,
        specimenVariant,
        tags: finalTags,
      });

      setTitle('');
      setNote('');
      setUploadedImages([]);
      setError('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compose-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto studio-scrollbar rounded-2xl border shadow-2xl animate-modal-enter"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-ink)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--studio-border)' }}
        >
          <h2 id="compose-modal-title" className="font-display text-base font-bold">
            {promptQuestion ? 'Answer Daily Prompt' : 'Log New Progress'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close composer"
            className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {promptQuestion && (
            <div
              className="p-3 rounded-xl border flex items-start gap-2.5 text-xs"
              style={{
                backgroundColor: 'var(--studio-surface-muted)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <MessageSquareText
                size={15}
                className="shrink-0 mt-0.5"
                style={{ color: 'var(--studio-accent)' }}
              />
              <div className="min-w-0">
                <div
                  className="font-mono-tabular text-[11px] font-semibold"
                  style={{ color: 'var(--studio-accent)' }}
                >
                  Today&apos;s prompt thread
                </div>
                <p className="font-medium leading-snug mt-0.5">{promptQuestion}</p>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl text-xs font-medium bg-rose-500/15 text-rose-500">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="pin-title" className="block text-xs font-semibold mb-1.5">
              Headline
            </label>
            <input
              id="pin-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setError('');
              }}
              placeholder="e.g. Smoothed masonry column balance"
              className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-transparent focus:outline-none"
              style={{ borderColor: 'var(--studio-border)' }}
            />
          </div>

          <div className="relative">
            <label htmlFor="pin-note" className="block text-xs font-semibold mb-1.5">
              What did you build, fix, or discover?
            </label>
            {mentionCandidates.length > 0 && (
              <div className="absolute bottom-full left-0 mb-1.5 z-20">
                <MentionAutocompletePopover
                  candidates={mentionCandidates}
                  selectedIndex={mentionIndex}
                  onSelect={insertMention}
                />
              </div>
            )}
            <textarea
              ref={noteInputRef}
              id="pin-note"
              rows={3}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setNoteCursor(e.target.selectionStart ?? e.target.value.length);
                setError('');
              }}
              onClick={(e) =>
                setNoteCursor(e.currentTarget.selectionStart ?? note.length)
              }
              onKeyUp={(e) =>
                setNoteCursor(e.currentTarget.selectionStart ?? note.length)
              }
              onKeyDown={handleNoteKeyDown}
              placeholder="Share notes, @mention a maker, or add #topics..."
              className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-transparent focus:outline-none resize-none"
              style={{ borderColor: 'var(--studio-border)' }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="pin-category" className="block text-xs font-semibold mb-1.5">
                Category
              </label>
              <select
                id="pin-category"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as ProgressPin['category'])
                }
                className="w-full px-3 py-2 rounded-xl border text-sm cursor-pointer"
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundColor: 'var(--studio-surface)',
                  color: 'var(--studio-ink)',
                }}
              >
                <option value="development">Development</option>
                <option value="creative">Creative</option>
                <option value="random">Random</option>
              </select>
            </div>

            <div>
              <label htmlFor="pin-aspect" className="block text-xs font-semibold mb-1.5">
                Card Proportion
              </label>
              <select
                id="pin-aspect"
                value={aspectRatio}
                onChange={(e) =>
                  setAspectRatio(e.target.value as ProgressPin['aspectRatio'])
                }
                className="w-full px-3 py-2 rounded-xl border text-sm cursor-pointer"
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundColor: 'var(--studio-surface)',
                  color: 'var(--studio-ink)',
                }}
              >
                <option value="4/3">Landscape (4:3)</option>
                <option value="3/4">Portrait (3:4)</option>
                <option value="1/1">Square (1:1)</option>
              </select>
            </div>
          </div>

          {/* Visual Card Style */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="inline-flex items-center gap-1 p-0.5 rounded-xl border"
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundColor: 'var(--studio-surface-muted)',
                }}
              >
                {(['specimen', 'sticker'] as const).map((mode) => {
                  const active = visualType === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setVisualType(mode)}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold studio-smooth cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--studio-surface)' : 'transparent',
                        color: active ? 'var(--studio-ink)' : 'var(--studio-ink-muted)',
                      }}
                    >
                      {mode === 'specimen' ? 'Note Card' : 'Cat Sticker'}
                    </button>
                  );
                })}
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer hover:opacity-80">
                <ImagePlus size={13} />
                <span>
                  {uploadedImages.length > 0
                    ? `Add Photos (${uploadedImages.length}/6)`
                    : 'Upload Photos'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            </div>

            {uploadedImages.length > 0 && visualType === 'image' ? (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  {uploadedImages.map((imgUrl, idx) => (
                    <div
                      key={`${idx}-${imgUrl.slice(0, 24)}`}
                      className="relative rounded-xl overflow-hidden border h-24"
                      style={{ borderColor: 'var(--studio-border)' }}
                    >
                      <img
                        src={imgUrl}
                        alt={`Upload ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      {idx === 0 && (
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-medium">
                          Cover
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setUploadedImages((prev) => {
                            const next = prev.filter((_, i) => i !== idx);
                            if (next.length === 0) setVisualType('specimen');
                            return next;
                          });
                        }}
                        aria-label={`Remove photo ${idx + 1}`}
                        className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-white cursor-pointer"
                      >
                        <X size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : visualType === 'sticker' ? (
              <StickerPicker
                compact
                title="Pick Pin Mascot"
                selectedUrl={selectedStickerUrl}
                onSelect={(s) => setSelectedStickerUrl(s.url)}
              />
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {SPECIMEN_OPTIONS.map((opt) => {
                  const active = specimenVariant === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setVisualType('specimen');
                        setSpecimenVariant(opt.id);
                      }}
                      className="px-2.5 py-2 rounded-xl border text-xs font-medium studio-smooth cursor-pointer"
                      style={{
                        borderColor: active
                          ? 'var(--studio-accent)'
                          : 'var(--studio-border)',
                        backgroundColor: active
                          ? 'var(--studio-surface-muted)'
                          : 'transparent',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="pin-tags" className="block text-xs font-semibold mb-1.5">
              Topics (comma separated)
            </label>
            <input
              id="pin-tags"
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border text-sm bg-transparent focus:outline-none"
              style={{ borderColor: 'var(--studio-border)' }}
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl text-xs font-semibold studio-smooth cursor-pointer disabled:opacity-60"
              style={{
                backgroundColor: 'var(--studio-accent)',
                color: 'var(--studio-accent-ink)',
              }}
            >
              {submitting ? 'Uploading & Publishing...' : 'Publish Pin'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
