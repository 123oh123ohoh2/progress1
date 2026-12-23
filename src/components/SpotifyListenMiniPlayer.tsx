import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Music, RefreshCw, X } from 'lucide-react';
import type { ListenSession } from '../services/progressApi';
import { SpotifyEqBars, SpotifyGlyph } from './SpotifyNowPlayingCard';

export const LISTEN_SESSION_CHANGED_EVENT = 'progress:listen-session-changed';

export function notifyListenSessionChanged() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(LISTEN_SESSION_CHANGED_EVENT));
}

interface SpotifyListenMiniPlayerProps {
  session: ListenSession;
  currentUsername: string;
  rightRailOpen: boolean;
  /** Shift up when the Watch Together video mini-player is also docked */
  stackedAboveVideo?: boolean;
  syncing?: boolean;
  onSync: (sessionId: string) => void;
  onClose: (sessionId: string) => void;
}

function getSpotifyTrackHref(session: ListenSession): string | undefined {
  if (!session.trackUri) return undefined;
  const match = session.trackUri.match(/^spotify:track:([A-Za-z0-9]{15,30})$/);
  if (match) {
    return `https://open.spotify.com/track/${match[1]}`;
  }
  return undefined;
}

function useSessionProgressPct(session: ListenSession) {
  const [now, setNow] = useState(() => Date.now());
  const isPlaying = session.isPlaying !== false;
  const hasProgress =
    typeof session.progressMs === 'number' &&
    typeof session.durationMs === 'number' &&
    session.durationMs > 0;

  useEffect(() => {
    if (!hasProgress || !isPlaying) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasProgress, isPlaying, session.id, session.progressMs, session.durationMs, session.updatedAt]);

  return useMemo(() => {
    if (
      !hasProgress ||
      typeof session.progressMs !== 'number' ||
      typeof session.durationMs !== 'number'
    ) {
      return { hasProgress: false, pct: 0 };
    }
    const baseMs = session.updatedAt ? Date.parse(session.updatedAt) : now;
    const delta = isPlaying && Number.isFinite(baseMs) ? Math.max(0, now - baseMs) : 0;
    const elapsed = Math.min(session.durationMs, Math.max(0, session.progressMs + delta));
    return {
      hasProgress: true,
      pct: Math.min(100, (elapsed / session.durationMs) * 100),
    };
  }, [hasProgress, session.progressMs, session.durationMs, session.updatedAt, isPlaying, now]);
}

export function SpotifyListenMiniPlayer({
  session,
  currentUsername,
  rightRailOpen,
  stackedAboveVideo = false,
  syncing = false,
  onSync,
  onClose,
}: SpotifyListenMiniPlayerProps) {
  const [artFailed, setArtFailed] = useState(false);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  useEffect(() => {
    setArtFailed(false);
  }, [session.albumArt]);

  useEffect(() => {
    if (!dragPos) return;
    const onResize = () => {
      const rect = cardRef.current?.getBoundingClientRect();
      const w = rect?.width || 308;
      const h = rect?.height || 76;
      setDragPos((prev) => {
        if (!prev) return null;
        return {
          x: Math.max(12, Math.min(window.innerWidth - w - 12, prev.x)),
          y: Math.max(12, Math.min(window.innerHeight - h - 12, prev.y)),
        };
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [dragPos]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return;
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const rect = cardRef.current?.getBoundingClientRect();
    const w = rect?.width || 308;
    const h = rect?.height || 76;
    setDragPos({
      x: Math.max(12, Math.min(window.innerWidth - w - 12, e.clientX - drag.offsetX)),
      y: Math.max(12, Math.min(window.innerHeight - h - 12, e.clientY - drag.offsetY)),
    });
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  const { hasProgress, pct } = useSessionProgressPct(session);
  const isPlaying = session.isPlaying !== false;
  const isHost =
    session.hostUsername.toLowerCase() === currentUsername.toLowerCase();
  const listenerCount = Math.max(1, session.participants?.length || 1);
  const trackHref = getSpotifyTrackHref(session);
  const hasArt = Boolean(session.albumArt && !artFailed);

  const dockedClass = [
    stackedAboveVideo ? 'bottom-[318px]' : 'bottom-5',
    rightRailOpen ? 'right-4 sm:right-5 xl:right-[236px]' : 'right-4 sm:right-5',
  ].join(' ');

  return (
    <div
      ref={cardRef}
      role="region"
      aria-label={`Spotify Listen Together: ${session.trackName || session.hostUsername}`}
      data-testid="spotify-listen-mini-player"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`fixed z-40 w-[292px] sm:w-[312px] rounded-2xl overflow-hidden cursor-grab active:cursor-grabbing select-none touch-none text-white shadow-[0_14px_40px_rgba(0,0,0,0.28)] border border-white/15 backdrop-blur-xl transition-transform duration-200 ${
        dragPos ? '' : dockedClass
      }`}
      style={{
        background:
          'linear-gradient(125deg, rgba(10, 32, 22, 0.94) 0%, rgba(16, 62, 39, 0.92) 55%, rgba(20, 88, 52, 0.88) 100%)',
        ...(dragPos ? { left: dragPos.x, top: dragPos.y } : {}),
      }}
    >
      {/* Ambient blurred album art wash */}
      {hasArt && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <img
            src={session.albumArt}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover scale-150 blur-2xl opacity-45 saturate-150"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(110deg, rgba(9, 20, 15, 0.78) 0%, rgba(11, 28, 20, 0.62) 60%, rgba(12, 34, 22, 0.72) 100%)',
            }}
          />
        </div>
      )}

      {/* Main slim horizontal row */}
      <div className="relative px-3 py-2.5 flex items-center gap-3">
        {/* Album art with subtle Spotify corner badge */}
        <div className="relative w-12 h-12 shrink-0">
          {hasArt ? (
            <img
              src={session.albumArt}
              alt={session.trackName || 'Album art'}
              referrerPolicy="no-referrer"
              onError={() => setArtFailed(true)}
              className="w-12 h-12 rounded-xl object-cover shadow-md border border-white/15"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-white/12 border border-white/15 flex items-center justify-center text-[#7ef0a6]">
              <Music size={19} />
            </div>
          )}
          <span
            className="absolute -bottom-1 -right-1 w-4.5 h-4.5 rounded-full bg-[#0c1f16] border border-white/20 flex items-center justify-center text-[#1DB954] shadow-xs"
            aria-hidden="true"
          >
            <SpotifyGlyph size={10} />
          </span>
        </div>

        {/* Track info */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#9cf5b9] leading-none mb-1">
            {isPlaying && <SpotifyEqBars color="#86efac" playing className="h-2.5" />}
            <span className="truncate">
              {isHost
                ? `Hosting · ${listenerCount} listening`
                : `With @${session.hostUsername}`}
            </span>
          </div>

          {trackHref ? (
            <a
              href={trackHref}
              target="_blank"
              rel="noopener noreferrer"
              className="block font-display text-[13px] font-semibold text-white truncate hover:underline leading-tight"
            >
              {session.trackName || 'Spotify Session'}
            </a>
          ) : (
            <div className="font-display text-[13px] font-semibold text-white truncate leading-tight">
              {session.trackName || 'Spotify Session'}
            </div>
          )}

          {session.artistNames && (
            <div className="text-[11px] text-white/70 truncate leading-tight mt-0.5">
              {session.artistNames}
            </div>
          )}
        </div>

        {/* Sleek glass action buttons */}
        <div className="flex items-center gap-1 shrink-0">
          {!isHost && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => onSync(session.id)}
              aria-label="Sync Spotify playback"
              title="Sync playback"
              className="w-7 h-7 rounded-full bg-white/12 hover:bg-white/22 border border-white/15 flex items-center justify-center text-white cursor-pointer transition-colors disabled:opacity-50"
            >
              <RefreshCw size={12} className={syncing ? 'animate-spin' : ''} />
            </button>
          )}
          <button
            type="button"
            onClick={() => onClose(session.id)}
            aria-label="Close Spotify Listen Together pop-out"
            title="Dismiss"
            className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/22 border border-white/15 flex items-center justify-center text-white/85 hover:text-white cursor-pointer transition-colors"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Hairline bottom progress bar */}
      {hasProgress && (
        <div className="relative h-[2px] w-full bg-white/15">
          <div
            className="h-full bg-[#4ade80] transition-[width] duration-700 ease-linear"
            style={{ width: `${pct.toFixed(2)}%` }}
          />
        </div>
      )}
    </div>
  );
}
