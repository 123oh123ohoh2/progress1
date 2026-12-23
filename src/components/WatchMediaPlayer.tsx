import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Play, VideoOff } from 'lucide-react';
import type { WatchQueueItem } from '../types/studio';
import { buildSafeYouTubeEmbedUrl, isSafeHttpUrl } from '../utils/watchParty';

interface WatchMediaPlayerProps {
  item: WatchQueueItem | null;
  isPlaying: boolean;
  muted: boolean;
  volume: number; // 0..1
  /** Target seek time in seconds; applied when seekVersion increments or item switches */
  seekTargetSec: number;
  seekVersion: number;
  /** Current elapsed sec used to drive ambient canvas phase */
  elapsedSec: number;
  onTimeUpdate: (sec: number) => void;
  onDurationDetected: (itemId: string, durationSec: number) => void;
  onTitleDetected?: (itemId: string, title: string) => void;
  onEnded: (itemId: string) => void;
  onUserPlaybackToggle?: (playing: boolean) => void;
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  mute: () => void;
  unMute: () => void;
  setVolume: (vol: number) => void;
  getVideoData?: () => { title?: string };
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement,
    config: {
      host?: string;
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onError?: () => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace | null> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTNamespace | null>((resolve) => {
    let settled = false;
    const finish = (ns: YTNamespace | null) => {
      if (settled) return;
      settled = true;
      resolve(ns);
    };

    const timeoutId = window.setTimeout(() => finish(window.YT?.Player ? window.YT : null), 7000);

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') prevReady();
      window.clearTimeout(timeoutId);
      finish(window.YT ?? null);
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeoutId);
        ytApiPromise = null;
        finish(null);
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

export function WatchMediaPlayer({
  item,
  isPlaying,
  muted,
  volume,
  seekTargetSec,
  seekVersion,
  elapsedSec,
  onTimeUpdate,
  onDurationDetected,
  onTitleDetected,
  onEnded,
  onUserPlaybackToggle,
}: WatchMediaPlayerProps) {
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [ytFallbackMode, setYtFallbackMode] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const ytReadyRef = useRef(false);
  const lastRemoteCommandRef = useRef<number>(0);
  const ignoreAutoPlayUntilRef = useRef<number>(0);

  const playingRef = useRef(isPlaying);
  const itemRef = useRef(item);
  const elapsedRef = useRef(elapsedSec);
  const onTimeUpdateRef = useRef(onTimeUpdate);
  const onDurationRef = useRef(onDurationDetected);
  const onTitleRef = useRef(onTitleDetected);
  const onEndedRef = useRef(onEnded);
  const onUserToggleRef = useRef(onUserPlaybackToggle);

  playingRef.current = isPlaying;
  itemRef.current = item;
  elapsedRef.current = elapsedSec;
  onTimeUpdateRef.current = onTimeUpdate;
  onDurationRef.current = onDurationDetected;
  onTitleRef.current = onTitleDetected;
  onEndedRef.current = onEnded;
  onUserToggleRef.current = onUserPlaybackToggle;

  useEffect(() => {
    setMediaError(null);
    setAutoplayBlocked(false);
    setYtFallbackMode(false);
  }, [item?.id]);

  // 1. Ambient Procedural Canvas Renderer
  useEffect(() => {
    if (!item || item.sourceType !== 'ambient') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = elapsedRef.current * 0.85;

    const renderFrame = () => {
      const width = canvas.width;
      const height = canvas.height;
      const current = itemRef.current;
      const accent = current?.accentHex || '#E2B714';
      const mode = current?.visualMode || 'terrain';

      if (playingRef.current) {
        phase += 0.025;
      }

      ctx.fillStyle = '#121316';
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += 48) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      ctx.strokeStyle = accent;

      if (mode === 'terrain') {
        const rows = 16;
        for (let r = 0; r < rows; r++) {
          ctx.beginPath();
          ctx.globalAlpha = 0.25 + (r / rows) * 0.7;
          ctx.lineWidth = r % 4 === 0 ? 2 : 1.1;
          const baseY = 95 + r * 18;
          for (let x = 36; x <= width - 36; x += 10) {
            const norm = (x - width / 2) / 140;
            const ridge =
              Math.sin(x * 0.018 + phase + r * 0.35) * 18 +
              Math.cos(x * 0.009 - phase * 0.7 + r * 0.2) * 12;
            const envelope = Math.exp(-norm * norm * 0.35);
            const y = baseY - ridge * envelope - Math.sin(r * 0.4 + phase) * 6;
            if (x === 36) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      } else if (mode === 'oscilloscope') {
        for (let layer = 0; layer < 3; layer++) {
          ctx.beginPath();
          ctx.globalAlpha = layer === 0 ? 0.95 : 0.35;
          ctx.lineWidth = layer === 0 ? 2.6 : 1.4;
          for (let x = 24; x <= width - 24; x += 4) {
            const t = x * 0.02 + phase * (1.4 + layer * 0.4);
            const y =
              height / 2 +
              Math.sin(t) * (46 - layer * 10) +
              Math.sin(t * 2.5 + phase) * 18;
            if (x === 24) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      } else if (mode === 'typography') {
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#ECE8DF';
        ctx.font = '700 42px "DM Sans", sans-serif';
        const offsetX = Math.sin(phase * 0.8) * 28;
        ctx.fillText('FORM & RHYTHM', 64 + offsetX, height / 2 - 14);
        ctx.fillStyle = accent;
        ctx.fillRect(64 - offsetX * 0.6, height / 2 + 8, 280, 4);
        ctx.fillStyle = 'rgba(236, 232, 223, 0.55)';
        ctx.font = '500 15px "JetBrains Mono", monospace';
        ctx.fillText(
          `FRAME ${String(Math.floor(phase * 24) % 999).padStart(3, '0')} · STUDIO SYNC`,
          64,
          height / 2 + 44
        );
      } else {
        const cx = width / 2;
        const cy = height / 2;
        for (let i = 1; i <= 7; i++) {
          ctx.globalAlpha = 0.2 + i * 0.1;
          ctx.lineWidth = i === 5 ? 2.2 : 1.2;
          const rx = i * 44 + Math.sin(phase + i * 0.5) * 12;
          const ry = i * 24 + Math.cos(phase + i * 0.4) * 8;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, phase * 0.15, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [item?.id, item?.sourceType]);

  // 2. YouTube IFrame API Renderer
  useEffect(() => {
    if (!item || item.sourceType !== 'youtube' || !item.youtubeId) return;
    const videoId = item.youtubeId;
    const currentItemId = item.id;
    let cancelled = false;
    ytReadyRef.current = false;

    const container = ytContainerRef.current;
    if (!container) return;
    container.innerHTML = '';
    const mountEl = document.createElement('div');
    mountEl.style.width = '100%';
    mountEl.style.height = '100%';
    container.appendChild(mountEl);

    loadYouTubeIframeApi().then((YT) => {
      if (cancelled || !ytContainerRef.current) return;
      if (!YT || !YT.Player) {
        setYtFallbackMode(true);
        return;
      }

      try {
        const player = new YT.Player(mountEl, {
          host: 'https://www.youtube-nocookie.com',
          videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            controls: 1,
            autoplay: 0,
            start: Math.floor(elapsedRef.current || 0),
          },
          events: {
            onReady: (ev) => {
              if (cancelled) return;
              ytReadyRef.current = true;
              const p = ev.target;
              p.setVolume(Math.round(volume * 100));
              if (muted) p.mute();
              else p.unMute();

              const dur = Math.floor(p.getDuration() || 0);
              if (dur > 0) onDurationRef.current(currentItemId, dur);

              const data = p.getVideoData?.();
              if (data?.title && itemRef.current?.title.startsWith('YouTube · ')) {
                onTitleRef.current?.(currentItemId, data.title);
              }

              if (playingRef.current) {
                ignoreAutoPlayUntilRef.current = 0;
                lastRemoteCommandRef.current = Date.now();
                if (elapsedRef.current > 2) {
                  p.seekTo(elapsedRef.current, true);
                }
                p.playVideo();
              } else {
                // Prevent YouTube seekTo/ready buffering from auto-playing a paused watch party
                ignoreAutoPlayUntilRef.current = Date.now() + 2500;
                lastRemoteCommandRef.current = Date.now();
                const currentPos = Number(p.getCurrentTime?.() || 0);
                if (elapsedRef.current > 2 && Math.abs(currentPos - elapsedRef.current) > 2) {
                  p.seekTo(elapsedRef.current, true);
                }
                p.pauseVideo();
              }
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              const endedCode = YT.PlayerState?.ENDED ?? 0;
              const playingCode = YT.PlayerState?.PLAYING ?? 1;
              const pausedCode = YT.PlayerState?.PAUSED ?? 2;

              if (ev.data === playingCode) {
                if (!playingRef.current && Date.now() < ignoreAutoPlayUntilRef.current) {
                  lastRemoteCommandRef.current = Date.now();
                  ev.target.pauseVideo();
                  return;
                }
                setAutoplayBlocked(false);
                const dur = Math.floor(ev.target.getDuration() || 0);
                if (dur > 0) onDurationRef.current(currentItemId, dur);
                const data = ev.target.getVideoData?.();
                if (data?.title && itemRef.current?.title.startsWith('YouTube · ')) {
                  onTitleRef.current?.(currentItemId, data.title);
                }
                if (Date.now() - lastRemoteCommandRef.current > 1500 && !playingRef.current) {
                  onUserToggleRef.current?.(true);
                }
              } else if (ev.data === pausedCode) {
                if (Date.now() - lastRemoteCommandRef.current > 1500 && playingRef.current) {
                  onUserToggleRef.current?.(false);
                }
              } else if (ev.data === endedCode) {
                onEndedRef.current(currentItemId);
              }
            },
            onError: () => {
              if (cancelled) return;
              setMediaError(
                'This YouTube video does not allow embedded playback. Try another link or open it on YouTube.'
              );
            },
          },
        });
        ytPlayerRef.current = player;
      } catch {
        setYtFallbackMode(true);
      }
    });

    const pollTimer = window.setInterval(() => {
      if (cancelled || !ytReadyRef.current || !ytPlayerRef.current) return;
      try {
        const cur = ytPlayerRef.current.getCurrentTime?.();
        if (typeof cur === 'number' && Number.isFinite(cur)) {
          onTimeUpdateRef.current(cur);
        }
        const dur = ytPlayerRef.current.getDuration?.();
        if (typeof dur === 'number' && dur > 0) {
          onDurationRef.current(currentItemId, Math.floor(dur));
        }
      } catch {
        // Ignore transient player polling error
      }
    }, 500);

    return () => {
      cancelled = true;
      ytReadyRef.current = false;
      window.clearInterval(pollTimer);
      try {
        ytPlayerRef.current?.destroy();
      } catch {
        // Ignore destroy error
      }
      ytPlayerRef.current = null;
    };
  }, [item?.id, item?.sourceType, item?.youtubeId]);

  // Sync YouTube play/pause
  useEffect(() => {
    if (!item || item.sourceType !== 'youtube' || !ytReadyRef.current || !ytPlayerRef.current) {
      return;
    }
    try {
      lastRemoteCommandRef.current = Date.now();
      if (isPlaying) {
        ignoreAutoPlayUntilRef.current = 0;
        ytPlayerRef.current.playVideo();
      } else {
        ignoreAutoPlayUntilRef.current = Date.now() + 2500;
        ytPlayerRef.current.pauseVideo();
      }
    } catch {
      // Ignore YT API call error
    }
  }, [isPlaying, item?.id, item?.sourceType]);

  // Sync YouTube volume/mute
  useEffect(() => {
    if (!item || item.sourceType !== 'youtube' || !ytReadyRef.current || !ytPlayerRef.current) {
      return;
    }
    try {
      ytPlayerRef.current.setVolume(Math.round(volume * 100));
      if (muted) ytPlayerRef.current.mute();
      else ytPlayerRef.current.unMute();
    } catch {
      // Ignore YT API call error
    }
  }, [muted, volume, item?.id, item?.sourceType]);

  // Sync YouTube seek
  useEffect(() => {
    if (!item || item.sourceType !== 'youtube' || seekVersion === 0) return;
    if (!ytReadyRef.current || !ytPlayerRef.current) return;
    try {
      lastRemoteCommandRef.current = Date.now();
      if (!playingRef.current) {
        ignoreAutoPlayUntilRef.current = Date.now() + 2500;
      }
      ytPlayerRef.current.seekTo(Math.max(0, seekTargetSec), true);
      if (!playingRef.current) {
        ytPlayerRef.current.pauseVideo();
      }
    } catch {
      // Ignore seek error
    }
  }, [seekVersion, seekTargetSec, item?.id, item?.sourceType]);

  // 3. Direct HTML5 Video Sync
  useEffect(() => {
    if (!item || item.sourceType !== 'video') return;
    const vid = videoRef.current;
    if (!vid) return;
    vid.volume = Math.max(0, Math.min(1, volume));
    vid.muted = muted;
  }, [muted, volume, item?.id, item?.sourceType]);

  useEffect(() => {
    if (!item || item.sourceType !== 'video') return;
    const vid = videoRef.current;
    if (!vid) return;
    lastRemoteCommandRef.current = Date.now();
    if (isPlaying) {
      const maybePromise = vid.play();
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          setAutoplayBlocked(true);
        });
      }
    } else {
      vid.pause();
    }
  }, [isPlaying, item?.id, item?.sourceType]);

  useEffect(() => {
    if (!item || item.sourceType !== 'video' || seekVersion === 0) return;
    const vid = videoRef.current;
    if (!vid) return;
    try {
      if (Math.abs(vid.currentTime - seekTargetSec) > 0.75) {
        lastRemoteCommandRef.current = Date.now();
        vid.currentTime = Math.max(0, seekTargetSec);
        if (!playingRef.current) {
          vid.pause();
        }
      }
    } catch {
      // Ignore seek before metadata ready
    }
  }, [seekVersion, seekTargetSec, item?.id, item?.sourceType]);

  if (!item) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white/75 px-6 text-center">
        <VideoOff size={28} className="opacity-60" />
        <p className="text-sm font-medium">Nothing playing yet</p>
        <p className="text-xs text-white/55">
          Add a YouTube link, a direct video URL, or an ambient stream below to start watching.
        </p>
      </div>
    );
  }

  if (item.sourceType === 'ambient') {
    return (
      <canvas
        ref={canvasRef}
        width={800}
        height={450}
        data-testid="watch-together-canvas"
        className="w-full h-full block"
      />
    );
  }

  if (item.sourceType === 'youtube') {
    const safeEmbed = item.youtubeId
      ? buildSafeYouTubeEmbedUrl(item.youtubeId, Math.floor(elapsedRef.current || 0))
      : null;

    if (mediaError) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-white/85 px-6 text-center bg-[#121316]">
          <VideoOff size={28} className="opacity-70" />
          <p className="text-sm max-w-md">{mediaError}</p>
          {item.sourceUrl && isSafeHttpUrl(item.sourceUrl) && (
            <a
              href={item.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium text-white"
            >
              <span>Open on YouTube</span>
              <ExternalLink size={12} />
            </a>
          )}
        </div>
      );
    }

    if (ytFallbackMode && safeEmbed) {
      return (
        <iframe
          src={safeEmbed}
          title={item.title}
          className="w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      );
    }

    return <div ref={ytContainerRef} className="w-full h-full bg-[#121316]" />;
  }

  // Direct HTML5 Video
  if (!isSafeHttpUrl(item.sourceUrl)) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white/75 px-6 text-center">
        <VideoOff size={26} className="opacity-70" />
        <p className="text-sm">Invalid video URL.</p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-black">
      <video
        ref={videoRef}
        src={item.sourceUrl}
        playsInline
        preload="metadata"
        className="w-full h-full object-contain bg-black"
        onLoadedMetadata={(e) => {
          const vid = e.currentTarget;
          if (Number.isFinite(vid.duration) && vid.duration > 0) {
            onDurationRef.current(item.id, Math.floor(vid.duration));
          }
          if (elapsedRef.current > 1 && vid.duration > elapsedRef.current) {
            lastRemoteCommandRef.current = Date.now();
            vid.currentTime = elapsedRef.current;
          }
          if (!playingRef.current) {
            vid.pause();
          }
        }}
        onTimeUpdate={(e) => onTimeUpdateRef.current(e.currentTarget.currentTime)}
        onEnded={() => onEndedRef.current(item.id)}
        onPlay={() => {
          setAutoplayBlocked(false);
          if (Date.now() - lastRemoteCommandRef.current > 900 && !playingRef.current) {
            onUserToggleRef.current?.(true);
          }
        }}
        onPause={() => {
          if (Date.now() - lastRemoteCommandRef.current > 900 && playingRef.current) {
            onUserToggleRef.current?.(false);
          }
        }}
        onError={() =>
          setMediaError("Couldn't load this video file. Check that the link is a direct MP4/WebM URL allowing playback.")
        }
      />

      {mediaError && (
        <div className="absolute inset-0 bg-[#121316]/95 flex flex-col items-center justify-center gap-2 text-white/85 px-6 text-center">
          <VideoOff size={26} className="opacity-70" />
          <p className="text-sm max-w-md">{mediaError}</p>
        </div>
      )}

      {autoplayBlocked && !mediaError && (
        <button
          type="button"
          onClick={() => {
            const vid = videoRef.current;
            if (!vid) return;
            vid.play().then(() => setAutoplayBlocked(false)).catch(() => {
              vid.muted = true;
              void vid.play().then(() => setAutoplayBlocked(false));
            });
          }}
          className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center gap-2 text-white cursor-pointer"
        >
          <span className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center">
            <Play size={22} className="fill-current ml-0.5" />
          </span>
          <span className="text-xs font-medium">Tap to sync video playback</span>
        </button>
      )}
    </div>
  );
}
