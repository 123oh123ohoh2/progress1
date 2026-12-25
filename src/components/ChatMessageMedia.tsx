import { useEffect, useRef, useState } from 'react';
import {
  CornerDownRight,
  ExternalLink,
  Gamepad2,
  Music,
  Pause,
  Play,
  Search,
  Sparkles,
  Tv,
  Users,
  X,
} from 'lucide-react';
import { searchSpotifyTracks } from '../services/progressApi';
import { parseRichMessageSegments } from '../utils/backendAdapter';
import { buildWatchInviteData, normalizeRoomCode } from '../utils/watchParty';
import type {
  ChatGameData,
  ChatReplyRef,
  ChatSongData,
  MakerProfile,
  SpotifySearchTrack,
  WatchInviteData,
  WatchParty,
} from '../types/studio';
import { MakerAvatar } from './MakerAvatar';

const DEMO_FALLBACK_TRACKS: SpotifySearchTrack[] = [
  {
    id: 'demo-1',
    name: 'Nights',
    artists: 'Frank Ocean',
    spotifyUrl: 'https://open.spotify.com/search/Frank%20Ocean%20Nights',
  },
  {
    id: 'demo-2',
    name: 'Resonance',
    artists: 'HOME',
    spotifyUrl: 'https://open.spotify.com/search/HOME%20Resonance',
  },
  {
    id: 'demo-3',
    name: 'Lovers Rock',
    artists: 'TV Girl',
    spotifyUrl: 'https://open.spotify.com/search/TV%20Girl%20Lovers%20Rock',
  },
  {
    id: 'demo-4',
    name: 'Chamber Of Reflection',
    artists: 'Mac DeMarco',
    spotifyUrl: 'https://open.spotify.com/search/Mac%20DeMarco%20Chamber%20Of%20Reflection',
  },
  {
    id: 'demo-5',
    name: 'Midnight Pretenders',
    artists: 'Tomoko Aran',
    spotifyUrl: 'https://open.spotify.com/search/Tomoko%20Aran%20Midnight%20Pretenders',
  },
];

let activePreviewAudio: HTMLAudioElement | null = null;
let activePreviewListener: ((playingUrl: string | null) => void) | null = null;

function stopSharedPreview() {
  if (activePreviewAudio) {
    activePreviewAudio.pause();
    activePreviewAudio = null;
  }
  activePreviewListener?.(null);
}

export function ChatRichMessageText({
  text,
  inverted = false,
  makersById,
  onOpenMaker,
}: {
  text: string;
  inverted?: boolean;
  makersById?: Record<string, MakerProfile>;
  onOpenMaker?: (handle: string) => void;
}) {
  const segments = parseRichMessageSegments(text);
  if (segments.length === 0) return null;

  return (
    <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
      {segments.map((seg, idx) => {
        if (seg.type === 'text') {
          return <span key={idx}>{seg.text}</span>;
        }
        if (seg.type === 'url') {
          return (
            <a
              key={idx}
              href={seg.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:opacity-80 break-all font-medium"
              style={{ color: inverted ? 'var(--studio-accent-ink)' : 'var(--studio-accent)' }}
            >
              {seg.url}
            </a>
          );
        }
        const matchedMaker = makersById
          ? makersById[seg.handle] ||
            Object.values(makersById).find(
              (m) => m.handle.toLowerCase() === seg.handle.toLowerCase()
            )
          : undefined;
        const targetHandle = matchedMaker?.handle ?? seg.handle;
        return (
          <button
            key={idx}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenMaker?.(targetHandle);
            }}
            aria-label={`View profile for @${targetHandle}`}
            className="inline font-semibold underline underline-offset-2 hover:opacity-80 cursor-pointer"
            style={{
              color: inverted ? 'var(--studio-accent-ink)' : 'var(--studio-accent)',
            }}
          >
            @{seg.handle}
          </button>
        );
      })}
    </span>
  );
}

export function MentionAutocompletePopover({
  candidates,
  selectedIndex,
  onSelect,
}: {
  candidates: MakerProfile[];
  selectedIndex: number;
  onSelect: (maker: MakerProfile) => void;
}) {
  if (candidates.length === 0) return null;

  return (
    <div
      className="w-full sm:w-72 rounded-2xl border border-b-[3px] shadow-xl overflow-hidden animate-modal-enter"
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
        borderBottomColor: 'color-mix(in srgb, var(--studio-ink) 18%, var(--studio-border))',
      }}
      role="listbox"
      aria-label="Mention a maker"
    >
      <div
        className="px-3 py-1.5 text-[10px] font-mono-tabular uppercase tracking-wider border-b"
        style={{
          color: 'var(--studio-ink-muted)',
          borderColor: 'var(--studio-border)',
          backgroundColor: 'var(--studio-surface-muted)',
        }}
      >
        Mention a maker
      </div>
      <div className="max-h-48 overflow-y-auto studio-scrollbar p-1 space-y-0.5">
        {candidates.map((maker, idx) => {
          const active = idx === selectedIndex;
          return (
            <button
              key={maker.id}
              type="button"
              role="option"
              aria-selected={active}
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(maker);
              }}
              className="w-full px-2.5 py-1.5 rounded-xl flex items-center gap-2.5 text-left cursor-pointer studio-smooth"
              style={{
                backgroundColor: active ? 'var(--studio-surface-muted)' : 'transparent',
              }}
            >
              <MakerAvatar maker={maker} size="xs" showOnlineDot />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold truncate">{maker.name}</div>
                <div
                  className="text-[11px] font-mono-tabular truncate"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  @{maker.handle}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ChatReplyQuote({
  replyTo,
  inverted = false,
  onJump,
  onOpenAuthor,
}: {
  replyTo: ChatReplyRef;
  inverted?: boolean;
  onJump?: (messageId: string) => void;
  onOpenAuthor?: (handle: string) => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onJump?.(replyTo.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onJump?.(replyTo.id);
        }
      }}
      className="w-full max-w-full min-w-0 overflow-hidden text-left mb-1.5 px-2.5 py-1.5 rounded-xl border-l-2 flex items-center gap-2 text-xs transition-opacity hover:opacity-90 cursor-pointer"
      style={{
        borderLeftColor: inverted ? 'var(--studio-accent-ink)' : 'var(--studio-accent)',
        backgroundColor: inverted
          ? 'rgba(255, 255, 255, 0.14)'
          : 'var(--studio-surface)',
        color: inverted ? 'var(--studio-accent-ink)' : 'var(--studio-ink)',
      }}
    >
      <CornerDownRight size={12} className="shrink-0 opacity-75" />
      <button
        type="button"
        onClick={(e) => {
          if (onOpenAuthor) {
            e.stopPropagation();
            onOpenAuthor(replyTo.author);
          }
        }}
        className={`font-mono-tabular font-semibold shrink-0 ${
          onOpenAuthor ? 'hover:underline cursor-pointer' : ''
        }`}
      >
        @{replyTo.author}
      </button>
      <span className="truncate opacity-80">
        {replyTo.body?.trim() ? replyTo.body.slice(0, 120) : 'Image attachment'}
      </span>
    </div>
  );
}

export function ChatSongCard({ song }: { song: ChatSongData }) {
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    return () => {
      if (activePreviewAudio?.src === song.previewUrl) {
        stopSharedPreview();
      }
    };
  }, [song.previewUrl]);

  const handleTogglePreview = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!song.previewUrl) return;

    if (isPlaying && activePreviewAudio) {
      stopSharedPreview();
      return;
    }

    stopSharedPreview();
    const audio = new Audio(song.previewUrl);
    audio.volume = 0.7;
    activePreviewAudio = audio;
    activePreviewListener = (url) => {
      setIsPlaying(url === song.previewUrl);
    };
    audio.addEventListener('ended', () => {
      if (activePreviewAudio === audio) {
        stopSharedPreview();
      }
    });
    audio
      .play()
      .then(() => {
        setIsPlaying(true);
      })
      .catch(() => {
        stopSharedPreview();
      });
  };

  const href = song.spotifyUrl || song.trackUrl || '#';

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-1.5 flex items-center gap-3 p-2.5 rounded-2xl border border-b-[3px] w-full max-w-xs min-w-0 transition-[transform,opacity] duration-120 hover:opacity-95 active:translate-y-[1px] active:border-b"
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
        borderBottomColor: 'color-mix(in srgb, #1DB954 34%, var(--studio-border))',
        color: 'var(--studio-ink)',
      }}
    >
      {song.albumArt ? (
        <img
          src={song.albumArt}
          alt={song.name}
          referrerPolicy="no-referrer"
          className="w-11 h-11 rounded-xl object-cover shrink-0"
        />
      ) : (
        <div
          className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'rgba(29, 185, 84, 0.14)',
            color: '#1DB954',
          }}
        >
          <Music size={18} />
        </div>
      )}

      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold truncate">{song.name}</div>
        <div
          className="text-[11px] truncate mt-0.5"
          style={{ color: 'var(--studio-ink-muted)' }}
        >
          {song.artists}
        </div>
        <div className="inline-flex items-center gap-1 mt-1 text-[10px] font-mono-tabular font-semibold text-[#1DB954]">
          <span>Spotify</span>
          <ExternalLink size={10} />
        </div>
      </div>

      {song.previewUrl && (
        <button
          type="button"
          onClick={handleTogglePreview}
          aria-label={isPlaying ? 'Pause 30s preview' : 'Play 30s preview'}
          className="w-9 h-9 rounded-xl border border-b-[2px] flex items-center justify-center shrink-0 cursor-pointer transition-[transform,opacity] duration-100 hover:opacity-90 active:translate-y-[1px] active:border-b"
          style={{
            backgroundColor: '#1DB954',
            borderColor: '#159342',
            color: '#FFFFFF',
          }}
        >
          {isPlaying ? <Pause size={13} /> : <Play size={13} className="ml-0.5" />}
        </button>
      )}
    </a>
  );
}

export function ChatGameCard({
  messageId,
  game,
  onPromptReply,
}: {
  messageId: string;
  game: ChatGameData;
  onPromptReply?: (hintText?: string) => void;
}) {
  const [selectedChoice, setSelectedChoice] = useState<'a' | 'b' | null>(null);

  const label =
    game.gameType === 'wyr'
      ? 'Would You Rather'
      : game.gameType === 'word'
      ? 'Word Association'
      : 'Emoji Story';

  return (
    <div
      className="mt-1.5 p-3.5 rounded-2xl border border-b-[3px] w-full max-w-sm min-w-0 space-y-2.5"
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
        borderBottomColor: 'color-mix(in srgb, var(--studio-ink) 18%, var(--studio-border))',
        color: 'var(--studio-ink)',
      }}
      data-game-id={messageId}
    >
      <div
        className="flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-wider font-semibold"
        style={{ color: 'var(--studio-accent)' }}
      >
        <Gamepad2 size={13} />
        <span>{label}</span>
      </div>

      <p className="text-sm font-medium leading-snug">{game.prompt}</p>

      {game.gameType === 'wyr' && game.optionA && game.optionB ? (
        <div className="grid grid-cols-1 gap-1.5">
          {(
            [
              { key: 'a', label: game.optionA },
              { key: 'b', label: game.optionB },
            ] as const
          ).map((opt) => {
            const active = selectedChoice === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSelectedChoice(opt.key)}
                className="w-full text-left px-3 py-2 rounded-xl border border-b-[2px] text-xs font-semibold transition-[transform,background-color] duration-100 cursor-pointer active:translate-y-[1px] active:border-b flex items-center justify-between gap-2"
                style={{
                  borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                  borderBottomColor: active
                    ? 'color-mix(in srgb, var(--studio-accent) 72%, black)'
                    : 'color-mix(in srgb, var(--studio-ink) 18%, var(--studio-border))',
                  backgroundColor: active
                    ? 'var(--studio-accent)'
                    : 'var(--studio-surface-muted)',
                  color: active ? 'var(--studio-accent-ink)' : 'var(--studio-ink)',
                }}
              >
                <span>{opt.label}</span>
                {active && <span className="font-mono-tabular text-[10px]">Picked</span>}
              </button>
            );
          })}
        </div>
      ) : (
        <button
          type="button"
          onClick={() =>
            onPromptReply?.(
              game.gameType === 'word'
                ? 'Type your next word...'
                : 'Add an emoji to the story...'
            )
          }
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-b-[2px] text-xs font-semibold transition-[transform,opacity] duration-100 cursor-pointer hover:opacity-90 active:translate-y-[1px] active:border-b"
          style={{
            borderColor: 'var(--studio-border)',
            borderBottomColor: 'color-mix(in srgb, var(--studio-ink) 20%, var(--studio-border))',
            backgroundColor: 'var(--studio-surface-muted)',
            color: 'var(--studio-ink)',
          }}
        >
          <Sparkles size={12} />
          <span>
            {game.gameType === 'word' ? 'Reply with a word →' : 'Add an emoji →'}
          </span>
        </button>
      )}
    </div>
  );
}

export function ChatImageAttachment({
  imageUrl,
  onOpen,
}: {
  imageUrl: string;
  onOpen: (url: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(imageUrl)}
      className="mt-1.5 block rounded-2xl overflow-hidden border max-w-full sm:max-w-xs cursor-zoom-in studio-smooth hover:opacity-95"
      style={{
        borderColor: 'var(--studio-border)',
        backgroundColor: 'var(--studio-surface-muted)',
      }}
    >
      <img
        src={imageUrl}
        alt="Shared chat image"
        loading="lazy"
        referrerPolicy="no-referrer"
        className="max-h-64 w-auto object-cover block"
      />
    </button>
  );
}

export function ChatImageLightbox({
  imageUrl,
  onClose,
}: {
  imageUrl: string | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!imageUrl) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [imageUrl, onClose]);

  if (!imageUrl) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close image preview"
        className="absolute top-4 right-4 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
      >
        <X size={18} />
      </button>
      <img
        src={imageUrl}
        alt="Full preview"
        referrerPolicy="no-referrer"
        onClick={(e) => e.stopPropagation()}
        className="max-w-full max-h-[88vh] rounded-2xl object-contain shadow-2xl"
      />
    </div>
  );
}

export function ChatTypingBar({ typingUsers }: { typingUsers: string[] }) {
  const isOpen = typingUsers.length > 0;
  const label =
    typingUsers.length === 1
      ? `@${typingUsers[0]} is typing`
      : typingUsers.length === 2
      ? `@${typingUsers[0]} and @${typingUsers[1]} are typing`
      : typingUsers.length > 2
      ? `${typingUsers.length} people are typing`
      : '';

  const lastLabelRef = useRef('');
  if (label) {
    lastLabelRef.current = label;
  }
  const displayLabel = label || lastLabelRef.current;

  return (
    <div
      className="typing-collapse"
      data-open={isOpen ? 'true' : 'false'}
      aria-live="polite"
      aria-hidden={!isOpen}
    >
      <div className="overflow-hidden min-h-0">
        <div
          className="px-4 py-1.5 text-xs font-medium flex items-center gap-2"
          style={{ color: 'var(--studio-ink-muted)' }}
        >
          <span className="inline-flex items-center gap-[3px] shrink-0" aria-hidden="true">
            <span
              className="w-1.5 h-1.5 rounded-full animate-typing-dot"
              style={{ backgroundColor: 'var(--studio-ink-muted)', animationDelay: '0ms' }}
            />
            <span
              className="w-1.5 h-1.5 rounded-full animate-typing-dot"
              style={{ backgroundColor: 'var(--studio-ink-muted)', animationDelay: '160ms' }}
            />
            <span
              className="w-1.5 h-1.5 rounded-full animate-typing-dot"
              style={{ backgroundColor: 'var(--studio-ink-muted)', animationDelay: '320ms' }}
            />
          </span>
          <span>{displayLabel}</span>
        </div>
      </div>
    </div>
  );
}

export function InstagramTypingBubble({
  partner,
  typingUsers,
}: {
  partner?: MakerProfile;
  typingUsers: string[];
}) {
  const isOpen = typingUsers.length > 0;
  const lastTyperRef = useRef('');
  if (typingUsers[0]) {
    lastTyperRef.current = typingUsers[0];
  }
  const activeTyper = typingUsers[0] || lastTyperRef.current || partner?.handle || 'someone';

  return (
    <div
      className="typing-collapse"
      data-open={isOpen ? 'true' : 'false'}
      aria-live="polite"
      aria-hidden={!isOpen}
      aria-label={isOpen ? `@${activeTyper} is typing` : undefined}
    >
      <div className="overflow-hidden min-h-0">
        <div className="flex items-center gap-2 px-4 sm:px-5 pt-1 pb-2.5">
          {partner && (
            <div className="w-6 shrink-0 flex items-center">
              <MakerAvatar maker={partner} size="xs" />
            </div>
          )}
          <div
            className="px-3 py-2 rounded-[18px] rounded-bl-[6px] inline-flex items-center gap-[5px] border"
            style={{
              backgroundColor: 'var(--studio-surface-muted)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full animate-typing-dot"
              style={{ backgroundColor: 'var(--studio-ink-muted)', animationDelay: '0ms' }}
            />
            <span
              className="w-1.5 h-1.5 rounded-full animate-typing-dot"
              style={{ backgroundColor: 'var(--studio-ink-muted)', animationDelay: '160ms' }}
            />
            <span
              className="w-1.5 h-1.5 rounded-full animate-typing-dot"
              style={{ backgroundColor: 'var(--studio-ink-muted)', animationDelay: '320ms' }}
            />
          </div>
          <span
            className="text-[11px] font-medium truncate"
            style={{ color: 'var(--studio-ink-muted)' }}
          >
            @{activeTyper} is typing
          </span>
        </div>
      </div>
    </div>
  );
}

export function ChatReplyComposerBar({
  replyTo,
  onCancel,
}: {
  replyTo: ChatReplyRef;
  onCancel: () => void;
}) {
  return (
    <div
      className="px-3 py-2 rounded-xl border border-b-[2px] border-l-[3px] flex items-center justify-between gap-3 text-xs animate-modal-enter"
      style={{
        backgroundColor: 'var(--studio-surface-muted)',
        borderColor: 'var(--studio-border)',
        borderLeftColor: 'var(--studio-accent)',
      }}
    >
      <div className="min-w-0 flex-1">
        <div className="font-mono-tabular font-semibold">
          Replying to @{replyTo.author}
        </div>
        <div className="truncate opacity-75">
          {replyTo.body?.trim() ? replyTo.body : 'Image attachment'}
        </div>
      </div>
      <button
        type="button"
        onClick={onCancel}
        aria-label="Cancel reply"
        className="p-1 rounded-lg hover:opacity-75 cursor-pointer shrink-0"
      >
        <X size={14} />
      </button>
    </div>
  );
}

export function SpotifySongSearchPopover({
  open,
  initialQuery = '',
  isLiveSession,
  onClose,
  onSelectTrack,
}: {
  open: boolean;
  initialQuery?: string;
  isLiveSession: boolean;
  onClose: () => void;
  onSelectTrack: (track: ChatSongData) => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<SpotifySearchTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery(initialQuery);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open, initialQuery]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(isLiveSession ? [] : DEMO_FALLBACK_TRACKS);
      setErrorText(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorText(null);

    const timer = window.setTimeout(async () => {
      if (isLiveSession) {
        const res = await searchSpotifyTracks(trimmed, 5);
        if (cancelled) return;
        setLoading(false);
        if (res.tracks.length > 0) {
          setResults(res.tracks);
          setErrorText(null);
        } else {
          setResults([]);
          setErrorText(res.error || 'No matching tracks found');
        }
      } else {
        const lower = trimmed.toLowerCase();
        const filtered = DEMO_FALLBACK_TRACKS.filter(
          (t) =>
            t.name.toLowerCase().includes(lower) ||
            t.artists.toLowerCase().includes(lower)
        );
        if (cancelled) return;
        setLoading(false);
        setResults(filtered);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query, isLiveSession]);

  if (!open) return null;

  return (
    <div
      className="w-full sm:w-[360px] rounded-2xl border border-b-[3px] shadow-xl overflow-hidden animate-modal-enter"
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
        borderBottomColor: 'color-mix(in srgb, var(--studio-ink) 18%, var(--studio-border))',
      }}
    >
      <div
        className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: 'var(--studio-surface-muted)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Music size={14} className="text-[#1DB954]" />
          <span>Share a Spotify Song</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Spotify song search"
          className="p-1 rounded-lg hover:opacity-75 cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      <div className="p-3 space-y-2.5">
        <div
          className="flex items-center gap-2 px-3 py-2 rounded-xl border"
          style={{
            backgroundColor: 'var(--studio-surface-muted)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <Search size={14} style={{ color: 'var(--studio-ink-muted)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search track or artist…"
            className="w-full bg-transparent text-xs focus:outline-none"
          />
        </div>

        <div className="max-h-56 overflow-y-auto studio-scrollbar space-y-1">
          {loading ? (
            <div
              className="py-5 text-center text-xs font-mono-tabular"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              Searching Spotify…
            </div>
          ) : results.length === 0 ? (
            <div
              className="py-5 text-center text-xs"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              {query.trim().length < 2
                ? 'Type at least 2 characters to search tracks.'
                : errorText || 'No tracks found.'}
            </div>
          ) : (
            results.map((track, idx) => (
              <button
                key={`${track.id || track.name}-${idx}`}
                type="button"
                onClick={() =>
                  onSelectTrack({
                    id: track.id,
                    name: track.name,
                    artists: track.artists,
                    albumArt: track.albumArt,
                    previewUrl: track.previewUrl,
                    spotifyUrl: track.spotifyUrl,
                  })
                }
                className="w-full p-2 rounded-xl flex items-center gap-2.5 text-left studio-smooth cursor-pointer hover:opacity-90"
                style={{ backgroundColor: 'var(--studio-surface-muted)' }}
              >
                {track.albumArt ? (
                  <img
                    src={track.albumArt}
                    alt={track.name}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-lg object-cover shrink-0"
                  />
                ) : (
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'rgba(29, 185, 84, 0.14)',
                      color: '#1DB954',
                    }}
                  >
                    <Music size={14} />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{track.name}</div>
                  <div
                    className="text-[11px] truncate"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    {track.artists}
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-[#1DB954] shrink-0">
                  Share
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function resizeChatImageToDataUrl(
  file: File,
  maxDim = 1280,
  quality = 0.85
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const result = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve(result);
      img.onload = () => {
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
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export function ChatWatchInviteCard({
  invite,
  liveParties = [],
  viewerCountsByRoom = {},
  onJoinWatchParty,
}: {
  invite: WatchInviteData;
  liveParties?: WatchParty[];
  viewerCountsByRoom?: Record<string, number>;
  onJoinWatchParty?: (partyCode: string) => void;
}) {
  const code = normalizeRoomCode(invite.partyCode);
  const matchingParty = liveParties.find((p) => normalizeRoomCode(p.code) === code);
  const isEnded = Boolean(matchingParty?.ended);
  const currentItem = matchingParty
    ? matchingParty.queue.find((q) => q.id === matchingParty.playback.currentItemId) ??
      matchingParty.queue[0] ??
      null
    : null;
  const displayTitle = matchingParty?.title || invite.partyTitle;
  const displayMedia = currentItem?.title || invite.mediaTitle;
  const displayThumb =
    (currentItem?.sourceType === 'youtube' ? currentItem.thumbnailUrl : undefined) ||
    (invite.sourceType === 'youtube' ? invite.thumbnailUrl : undefined);
  const liveCount = viewerCountsByRoom[code];
  const viewerCount = typeof liveCount === 'number' && liveCount > 0 ? liveCount : invite.viewerCount;

  return (
    <div
      className="mt-1.5 w-full max-w-[308px] rounded-2xl border border-b-[3px] overflow-hidden"
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
        borderBottomColor: isEnded
          ? 'var(--studio-border)'
          : 'color-mix(in srgb, var(--studio-accent) 34%, var(--studio-border))',
        color: 'var(--studio-ink)',
      }}
      data-testid="watch-invite-card"
    >
      <div className="p-3 flex items-start gap-3">
        {displayThumb ? (
          <img
            src={displayThumb}
            alt={displayMedia || displayTitle}
            referrerPolicy="no-referrer"
            className="w-16 h-11 rounded-lg object-cover shrink-0"
          />
        ) : (
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--studio-surface-muted)',
              color: isEnded ? 'var(--studio-ink-muted)' : 'var(--studio-accent)',
            }}
          >
            <Tv size={18} />
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div
            className="flex items-center gap-1.5 text-[11px] font-mono-tabular truncate"
            style={{ color: 'var(--studio-ink-muted)' }}
          >
            <span
              className="font-semibold"
              style={{ color: isEnded ? 'var(--studio-ink-muted)' : 'var(--studio-accent)' }}
            >
              Watch Party
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">#{code}</span>
            {typeof viewerCount === 'number' && viewerCount > 0 && !isEnded && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-0.5 shrink-0">
                  <Users size={10} />
                  {viewerCount}
                </span>
              </>
            )}
          </div>
          <div className="text-sm font-semibold truncate mt-0.5">{displayTitle}</div>
          {displayMedia && (
            <div
              className="text-xs truncate mt-0.5"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              {displayMedia}
            </div>
          )}
        </div>
      </div>

      <div
        className="px-3 py-2 border-t flex items-center justify-between gap-2"
        style={{
          borderColor: 'var(--studio-border)',
          backgroundColor: 'var(--studio-surface-muted)',
        }}
      >
        <span
          className="text-[11px] truncate"
          style={{ color: 'var(--studio-ink-muted)' }}
        >
          {isEnded
            ? 'This watch party ended'
            : invite.hostHandle
            ? `Hosted by @${invite.hostHandle}`
            : 'Open room'}
        </span>
        <button
          type="button"
          disabled={isEnded || !onJoinWatchParty}
          onClick={() => onJoinWatchParty?.(code)}
          className="px-3 py-1.5 rounded-xl border border-b-[2px] text-xs font-semibold transition-[transform,opacity] duration-100 cursor-pointer active:translate-y-[1px] active:border-b disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          style={{
            backgroundColor: isEnded ? 'var(--studio-surface)' : 'var(--studio-accent)',
            borderColor: isEnded
              ? 'var(--studio-border)'
              : 'color-mix(in srgb, var(--studio-accent) 76%, black)',
            color: isEnded ? 'var(--studio-ink-muted)' : 'var(--studio-accent-ink)',
          }}
        >
          {isEnded ? 'Ended' : 'Join Party'}
        </button>
      </div>
    </div>
  );
}

export function WatchPartyInvitePopover({
  open,
  parties,
  participantsByRoom = {},
  onClose,
  onSelectParty,
  onOpenWatchTogether,
}: {
  open: boolean;
  parties: WatchParty[];
  participantsByRoom?: Record<string, { handle: string }[]>;
  onClose: () => void;
  onSelectParty: (invite: WatchInviteData) => void;
  onOpenWatchTogether?: () => void;
}) {
  if (!open) return null;

  const activeParties = parties.filter((p) => !p.ended);

  return (
    <div
      className="w-full sm:w-[340px] rounded-2xl border border-b-[3px] shadow-xl overflow-hidden animate-modal-enter"
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
        borderBottomColor: 'color-mix(in srgb, var(--studio-ink) 18%, var(--studio-border))',
      }}
    >
      <div
        className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: 'var(--studio-surface-muted)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Tv size={14} style={{ color: 'var(--studio-accent)' }} />
          <span>Share Watch Party Invite</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close watch party invite picker"
          className="p-1 rounded-lg hover:opacity-75 cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      <div className="p-2.5 max-h-60 overflow-y-auto studio-scrollbar space-y-1.5">
        {activeParties.length === 0 ? (
          <div className="py-5 px-3 text-center space-y-2.5">
            <p className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
              No live watch parties right now.
            </p>
            {onOpenWatchTogether && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWatchTogether();
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold studio-smooth cursor-pointer"
                style={{
                  backgroundColor: 'var(--studio-accent)',
                  color: 'var(--studio-accent-ink)',
                }}
              >
                Open Watch Together
              </button>
            )}
          </div>
        ) : (
          activeParties.map((party) => {
            const code = normalizeRoomCode(party.code);
            const currentItem =
              party.queue.find((q) => q.id === party.playback.currentItemId) ??
              party.queue[0] ??
              null;
            const viewerCount = participantsByRoom[code]?.length ?? 0;

            return (
              <button
                key={code}
                type="button"
                onClick={() => onSelectParty(buildWatchInviteData(party, viewerCount))}
                className="w-full p-2.5 rounded-xl flex items-center gap-2.5 text-left studio-smooth cursor-pointer hover:opacity-90 border"
                style={{
                  backgroundColor: 'var(--studio-surface-muted)',
                  borderColor: 'var(--studio-border)',
                }}
              >
                {currentItem?.sourceType === 'youtube' && currentItem.thumbnailUrl ? (
                  <img
                    src={currentItem.thumbnailUrl}
                    alt={currentItem.title}
                    referrerPolicy="no-referrer"
                    className="w-12 h-8 rounded-md object-cover shrink-0"
                  />
                ) : (
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--studio-surface)',
                      color: 'var(--studio-accent)',
                    }}
                  >
                    <Tv size={15} />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{party.title}</div>
                  <div
                    className="text-[11px] truncate"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    {currentItem ? currentItem.title : `#${code}`}
                    {viewerCount > 0 ? ` · ${viewerCount} watching` : ''}
                  </div>
                </div>
                <span
                  className="text-[11px] font-semibold shrink-0"
                  style={{ color: 'var(--studio-accent)' }}
                >
                  Send
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
