import { useEffect, useState } from 'react';
import { ExternalLink, Music, Radio } from 'lucide-react';
import type { ListenSession, SpotifyNowPlayingTrack } from '../services/progressApi';

function formatClock(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0:00';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function SpotifyGlyph({ size = 14, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141 4.32-1.32 9.719-.66 13.439 1.621.361.181.54.78.302 1.2zm.12-3.36c-3.899-2.34-10.32-2.58-14.037-1.38-.6.181-1.2-.18-1.381-.72-.18-.6.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.72 1.621.539.3.719 1.02.42 1.56-.301.42-1.021.6-1.442.3z" />
    </svg>
  );
}

export function SpotifyEqBars({
  color = '#1DB954',
  playing = true,
  className = '',
}: {
  color?: string;
  playing?: boolean;
  className?: string;
}) {
  const heights = ['h-2.5', 'h-3', 'h-2'];
  const delays = ['0ms', '220ms', '410ms'];
  return (
    <span
      className={`inline-flex items-end gap-[2px] h-3 shrink-0 ${className}`}
      aria-hidden="true"
    >
      {heights.map((h, i) => (
        <span
          key={i}
          className={`w-[2px] rounded-full ${playing ? `${h} animate-eq-bar` : 'h-1 opacity-60'}`}
          style={{
            backgroundColor: color,
            animationDelay: playing ? delays[i] : undefined,
          }}
        />
      ))}
    </span>
  );
}

function useLiveTrackProgress(
  progressMs?: number,
  durationMs?: number,
  fetchedAt?: number,
  isPlaying?: boolean
) {
  const [now, setNow] = useState(() => Date.now());

  const hasProgress =
    typeof progressMs === 'number' &&
    typeof durationMs === 'number' &&
    durationMs > 0;

  useEffect(() => {
    if (!hasProgress || !isPlaying) return;
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hasProgress, isPlaying, progressMs, durationMs, fetchedAt]);

  if (!hasProgress || typeof progressMs !== 'number' || typeof durationMs !== 'number') {
    return { hasProgress: false, elapsed: 0, duration: 0, pct: 0 };
  }

  const base = fetchedAt ?? now;
  const elapsedRaw = isPlaying ? progressMs + Math.max(0, now - base) : progressMs;
  const elapsed = Math.max(0, Math.min(durationMs, elapsedRaw));
  const pct = Math.min(100, (elapsed / durationMs) * 100);
  return { hasProgress: true, elapsed, duration: durationMs, pct };
}

interface SpotifyNowPlayingCardProps {
  track: SpotifyNowPlayingTrack;
  compact?: boolean;
  sessionAction?: {
    isActiveHost?: boolean;
    busy?: boolean;
    onStartSession?: () => void;
    onEndSession?: () => void;
  };
}

export function SpotifyNowPlayingCard({
  track,
  compact = false,
  sessionAction,
}: SpotifyNowPlayingCardProps) {
  const [artFailed, setArtFailed] = useState(false);
  const artistLabel = track.artistNames || track.artistName || '';
  const safeHref =
    track.trackUrl && track.trackUrl.startsWith('https://open.spotify.com/')
      ? track.trackUrl
      : undefined;

  const { hasProgress, elapsed, duration, pct } = useLiveTrackProgress(
    track.progressMs,
    track.durationMs,
    track.fetchedAt,
    Boolean(track.isPlaying)
  );

  useEffect(() => {
    setArtFailed(false);
  }, [track.albumArt]);

  return (
    <div
      className={`rounded-2xl border studio-smooth relative overflow-hidden ${
        compact ? 'p-3.5' : 'p-4'
      }`}
      style={{
        backgroundColor: 'var(--studio-surface)',
        backgroundImage:
          'linear-gradient(135deg, rgba(29, 185, 84, 0.14) 0%, rgba(16, 185, 129, 0.04) 55%, transparent 100%)',
        borderColor: 'rgba(29, 185, 84, 0.28)',
      }}
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="inline-flex items-center gap-1.5 text-[10px] font-mono-tabular uppercase tracking-wider font-semibold text-[#1DB954]">
          <SpotifyGlyph size={12} />
          <span>{track.isPlaying ? 'Listening to Spotify' : 'Paused on Spotify'}</span>
          {track.isPlaying && <SpotifyEqBars color="#1DB954" playing />}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {sessionAction && (
            <button
              type="button"
              disabled={sessionAction.busy}
              onClick={
                sessionAction.isActiveHost
                  ? sessionAction.onEndSession
                  : sessionAction.onStartSession
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer studio-smooth disabled:opacity-50"
              style={{
                borderColor: sessionAction.isActiveHost
                  ? 'rgba(239, 68, 68, 0.35)'
                  : 'rgba(29, 185, 84, 0.32)',
                color: sessionAction.isActiveHost ? '#ef4444' : '#15803d',
                backgroundColor: sessionAction.isActiveHost
                  ? 'rgba(239, 68, 68, 0.08)'
                  : 'rgba(29, 185, 84, 0.1)',
              }}
            >
              <Radio size={11} />
              <span>
                {sessionAction.isActiveHost ? 'End Session' : 'Listen Together'}
              </span>
            </button>
          )}
          {safeHref && (
            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open track on Spotify"
              className="p-1 rounded-full hover:bg-[#1DB954]/15 transition-colors text-[#1DB954]"
            >
              <ExternalLink size={12} />
            </a>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3.5">
        {track.albumArt && !artFailed ? (
          <img
            src={track.albumArt}
            alt={track.trackName || 'Spotify album art'}
            referrerPolicy="no-referrer"
            onError={() => setArtFailed(true)}
            className="w-14 h-14 rounded-xl object-cover shrink-0 shadow-sm"
            style={{ boxShadow: '0 4px 14px rgba(0, 0, 0, 0.16)' }}
          />
        ) : (
          <div className="w-14 h-14 rounded-xl flex items-center justify-center bg-[#1DB954]/15 text-[#1DB954] shrink-0">
            <Music size={22} />
          </div>
        )}

        <div className="flex-1 min-w-0">
          {safeHref ? (
            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="block font-display text-sm font-bold truncate hover:underline leading-tight"
            >
              {track.trackName || 'Unknown track'}
            </a>
          ) : (
            <div className="font-display text-sm font-bold truncate leading-tight">
              {track.trackName || 'Unknown track'}
            </div>
          )}

          {artistLabel && (
            <div
              className="text-xs truncate mt-0.5"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              {artistLabel}
              {track.albumName ? ` · ${track.albumName}` : ''}
            </div>
          )}

          {hasProgress && (
            <div className="mt-2.5 flex items-center gap-2">
              <span
                className="text-[10px] font-mono-tabular shrink-0"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                {formatClock(elapsed)}
              </span>
              <div
                className="flex-1 h-1 rounded-full overflow-hidden"
                style={{ backgroundColor: 'color-mix(in srgb, var(--studio-ink) 12%, transparent)' }}
              >
                <div
                  className="h-full rounded-full bg-[#1DB954] transition-[width] duration-700 ease-linear"
                  style={{ width: `${pct.toFixed(2)}%` }}
                />
              </div>
              <span
                className="text-[10px] font-mono-tabular shrink-0"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                {formatClock(duration)}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface DmListenBannerProps {
  partnerHandle: string;
  track?: SpotifyNowPlayingTrack | null;
  session?: ListenSession | null;
  currentUsername?: string;
  busy?: boolean;
  onJoinAndSync: (sessionId: string) => void;
  onSync: (sessionId: string) => void;
  onLeave: (sessionId: string) => void;
  onEndSession: (sessionId: string) => void;
  onStartWithPartner?: () => void;
}

export function DmListenBanner({
  partnerHandle,
  track,
  session,
  currentUsername,
  busy = false,
  onJoinAndSync,
  onSync,
  onLeave,
  onEndSession,
  onStartWithPartner,
}: DmListenBannerProps) {
  const [artFailed, setArtFailed] = useState(false);

  const trackName = track?.trackName || session?.trackName || 'Listening to Spotify';
  const artistNames =
    track?.artistNames || track?.artistName || session?.artistNames || '';
  const albumArt = track?.albumArt || session?.albumArt || '';
  const isPlaying = track ? Boolean(track.isPlaying) : session?.isPlaying !== false;
  const progressMs =
    typeof track?.progressMs === 'number'
      ? track.progressMs
      : session?.progressMs;
  const durationMs =
    typeof track?.durationMs === 'number'
      ? track.durationMs
      : session?.durationMs;

  const { hasProgress, elapsed, duration, pct } = useLiveTrackProgress(
    progressMs,
    durationMs,
    track?.fetchedAt,
    isPlaying
  );

  useEffect(() => {
    setArtFailed(false);
  }, [albumArt]);

  const isHost = Boolean(
    currentUsername &&
      session &&
      session.hostUsername.toLowerCase() === currentUsername.toLowerCase()
  );
  const isJoined = Boolean(
    currentUsername &&
      session &&
      session.participants.some((p) => p.toLowerCase() === currentUsername.toLowerCase())
  );
  const safeHref =
    track?.trackUrl && track.trackUrl.startsWith('https://open.spotify.com/')
      ? track.trackUrl
      : undefined;

  return (
    <div
      className="px-4 sm:px-5 py-2 border-b relative overflow-hidden shrink-0 text-white"
      style={{
        background:
          'linear-gradient(120deg, #0b3320 0%, #115935 48%, #1db954 100%)',
        borderColor: 'rgba(11, 51, 32, 0.3)',
      }}
    >
      <div className="relative flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {albumArt && !artFailed ? (
            <img
              src={albumArt}
              alt={trackName}
              referrerPolicy="no-referrer"
              onError={() => setArtFailed(true)}
              className="w-8 h-8 rounded-lg object-cover shrink-0 shadow-xs border border-white/15"
            />
          ) : (
            <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/15 text-white shrink-0">
              <SpotifyGlyph size={15} />
            </div>
          )}

          <div className="flex items-center gap-2 min-w-0 flex-1">
            {isPlaying && <SpotifyEqBars color="#9af7ba" playing className="h-2.5" />}
            <div className="min-w-0 truncate text-xs leading-tight">
              {safeHref ? (
                <a
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-white hover:underline"
                >
                  {trackName}
                </a>
              ) : (
                <span className="font-semibold text-white">{trackName}</span>
              )}
              {artistNames && (
                <span className="text-white/75"> · {artistNames}</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!session && onStartWithPartner && (
            <button
              type="button"
              disabled={busy}
              onClick={onStartWithPartner}
              className="px-3 py-1 rounded-full bg-white text-[#0b3320] hover:bg-white/90 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 studio-smooth shadow-xs"
            >
              <Radio size={11} />
              <span>{busy ? 'Syncing…' : 'Listen Together'}</span>
            </button>
          )}

          {session && (
            <>
              {isHost ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onEndSession(session.id)}
                  className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50 studio-smooth"
                >
                  End
                </button>
              ) : isJoined ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onSync(session.id)}
                    className="px-2.5 py-1 rounded-full bg-white text-[#0b3320] hover:bg-white/90 text-[11px] font-bold cursor-pointer disabled:opacity-50 studio-smooth shadow-xs"
                  >
                    Sync
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onLeave(session.id)}
                    className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50 studio-smooth"
                  >
                    Leave
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onJoinAndSync(session.id)}
                  className="px-3 py-1 rounded-full bg-white text-[#0b3320] hover:bg-white/90 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 studio-smooth shadow-xs"
                >
                  <Radio size={11} />
                  <span>{busy ? 'Syncing…' : 'Listen Together'}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {hasProgress && (
        <div className="absolute left-0 right-0 bottom-0 h-[2px] bg-white/20">
          <div
            className="h-full bg-white/90 transition-[width] duration-700 ease-linear"
            style={{ width: `${pct.toFixed(2)}%` }}
          />
        </div>
      )}
    </div>
  );
}
