import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  GripHorizontal,
  Maximize2,
  Pause,
  Play,
  SkipForward,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  MakerProfile,
  WatchParty,
  WatchProtocolEvent,
} from '../types/studio';
import { formatTimecode } from '../utils/studioLogic';
import {
  computeSyncedElapsed,
  getNextQueueItem,
  makeWatchEventId,
} from '../utils/watchParty';
import { WatchMediaPlayer } from './WatchMediaPlayer';

interface WatchMiniPlayerProps {
  party: WatchParty;
  currentUser: MakerProfile;
  rightRailOpen: boolean;
  muted: boolean;
  volume: number;
  onToggleMute: () => void;
  onDispatchEvent: (event: WatchProtocolEvent) => void;
  onExpand: () => void;
  onClose: () => void;
}

const POPOUT_WIDTH = 340;

export function WatchMiniPlayer({
  party,
  currentUser,
  rightRailOpen,
  muted,
  volume,
  onToggleMute,
  onDispatchEvent,
  onExpand,
  onClose,
}: WatchMiniPlayerProps) {
  const activeItem = useMemo(
    () =>
      party.queue.find((q) => q.id === party.playback.currentItemId) ??
      party.queue[0] ??
      null,
    [party]
  );

  const [durationOverride, setDurationOverride] = useState<number>(0);
  const effectiveDuration = durationOverride || activeItem?.durationSec || 0;

  const [elapsedSec, setElapsedSec] = useState<number>(() =>
    activeItem ? computeSyncedElapsed(party.playback, effectiveDuration) : 0
  );
  const [seekTargetSec, setSeekTargetSec] = useState<number>(elapsedSec);
  const [seekVersion, setSeekVersion] = useState<number>(0);

  // Free drag position (null = docked cleanly in bottom-right corner)
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const lastPlaybackStampRef = useRef<string>('');
  const lastEndedItemRef = useRef<string | null>(null);

  const isPlaying = Boolean(party.playback.isPlaying && activeItem);

  useEffect(() => {
    setDurationOverride(0);
    lastEndedItemRef.current = null;
  }, [activeItem?.id]);

  // Sync position when remote/local playback state updates
  useEffect(() => {
    if (!activeItem) return;
    const pb = party.playback;
    const stamp = `${party.code}|${pb.currentItemId}|${pb.isPlaying}|${pb.updatedAt}`;
    if (lastPlaybackStampRef.current === '') {
      lastPlaybackStampRef.current = stamp;
      const target = computeSyncedElapsed(pb, effectiveDuration);
      setElapsedSec(target);
      setSeekTargetSec(target);
      return;
    }
    if (stamp === lastPlaybackStampRef.current) return;
    lastPlaybackStampRef.current = stamp;
    const target = computeSyncedElapsed(pb, effectiveDuration);
    setElapsedSec(target);
    setSeekTargetSec(target);
    setSeekVersion((v) => v + 1);
  }, [
    party.code,
    party.playback.currentItemId,
    party.playback.isPlaying,
    party.playback.elapsedSec,
    party.playback.updatedAt,
    activeItem?.id,
    effectiveDuration,
  ]);

  // Tick timer for ambient visual canvas streams
  useEffect(() => {
    if (!isPlaying || !activeItem || activeItem.sourceType !== 'ambient') return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => {
        const dur = effectiveDuration || 180;
        return prev + 1 >= dur ? 0 : prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, activeItem?.id, activeItem?.sourceType, effectiveDuration]);

  // Keep dragged card inside viewport on window resize
  useEffect(() => {
    if (!dragPos) return;
    const onResize = () => {
      const rect = cardRef.current?.getBoundingClientRect();
      const w = rect?.width || POPOUT_WIDTH;
      const h = rect?.height || 260;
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

  const handleDragStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
    };
  };

  const handleDragMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const rect = cardRef.current?.getBoundingClientRect();
    const w = rect?.width || POPOUT_WIDTH;
    const h = rect?.height || 260;
    const nextX = Math.max(12, Math.min(window.innerWidth - w - 12, e.clientX - drag.offsetX));
    const nextY = Math.max(12, Math.min(window.innerHeight - h - 12, e.clientY - drag.offsetY));
    setDragPos({ x: nextX, y: nextY });
  };

  const handleDragEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
    }
  };

  const emitPlayback = (next: {
    currentItemId?: string | null;
    isPlaying: boolean;
    elapsedSec: number;
  }) => {
    const ts = Date.now();
    onDispatchEvent({
      type: 'playback',
      eventId: makeWatchEventId('pb'),
      roomCode: party.code,
      playback: {
        currentItemId:
          next.currentItemId !== undefined ? next.currentItemId : activeItem?.id ?? null,
        isPlaying: next.isPlaying,
        elapsedSec: Math.max(0, next.elapsedSec),
        updatedAt: ts,
        updatedByHandle: currentUser.handle,
      },
      ts,
    });
  };

  const nextItem = getNextQueueItem(party.queue, activeItem?.id ?? null);

  const handleSkipNext = () => {
    if (!nextItem) return;
    setElapsedSec(0);
    setSeekTargetSec(0);
    setSeekVersion((v) => v + 1);
    emitPlayback({ currentItemId: nextItem.id, isPlaying: true, elapsedSec: 0 });
  };

  const handleMediaEnded = (endedItemId: string) => {
    if (lastEndedItemRef.current === endedItemId) return;
    lastEndedItemRef.current = endedItemId;
    if (nextItem) {
      handleSkipNext();
    } else if (activeItem?.sourceType === 'ambient') {
      setElapsedSec(0);
      setSeekTargetSec(0);
      setSeekVersion((v) => v + 1);
    } else {
      emitPlayback({ currentItemId: endedItemId, isPlaying: false, elapsedSec: effectiveDuration });
    }
  };

  if (!activeItem) return null;

  const dockedClass = rightRailOpen
    ? 'bottom-5 right-4 sm:right-5 xl:right-[236px]'
    : 'bottom-5 right-4 sm:right-5';

  return (
    <div
      ref={cardRef}
      role="region"
      aria-label={`Pop-out stream: ${party.title}`}
      data-testid="watch-mini-player"
      className={`fixed z-40 w-[312px] sm:w-[344px] rounded-2xl border overflow-hidden shadow-2xl ${
        dragPos ? '' : dockedClass
      }`}
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
        ...(dragPos ? { left: dragPos.x, top: dragPos.y } : {}),
      }}
    >
      {/* Draggable Header Bar */}
      <div
        onPointerDown={handleDragStart}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
        className="px-3 py-2 border-b flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing select-none touch-none"
        style={{ borderColor: 'var(--studio-border)' }}
        title="Drag to move"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal
            size={14}
            className="shrink-0 opacity-50"
            style={{ color: 'var(--studio-ink-muted)' }}
          />
          <Tv
            size={13}
            className="shrink-0"
            style={{ color: isPlaying ? 'var(--studio-accent)' : 'var(--studio-ink-muted)' }}
          />
          <button
            type="button"
            onClick={onExpand}
            className="text-left min-w-0 cursor-pointer"
          >
            <div className="font-display text-xs font-semibold truncate">{party.title}</div>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onExpand}
            aria-label="Return to Watch Together"
            title="Expand to Watch Together"
            className="p-1 rounded-lg border studio-smooth cursor-pointer hover:opacity-80"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <Maximize2 size={12} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pop-out stream"
            title="Close stream"
            className="p-1 rounded-lg border studio-smooth cursor-pointer hover:text-red-500"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Live Media Stage */}
      <div className="relative aspect-video bg-[#121316] overflow-hidden">
        <WatchMediaPlayer
          item={activeItem}
          isPlaying={isPlaying}
          muted={muted}
          volume={volume}
          seekTargetSec={seekTargetSec}
          seekVersion={seekVersion}
          elapsedSec={elapsedSec}
          onTimeUpdate={(sec) => setElapsedSec(sec)}
          onDurationDetected={(_itemId, dur) => {
            setDurationOverride((prev) => (prev === dur ? prev : dur));
          }}
          onEnded={handleMediaEnded}
          onUserPlaybackToggle={(playing) => emitPlayback({ isPlaying: playing, elapsedSec })}
        />
      </div>

      {/* Compact Playback Controls */}
      <div className="px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => emitPlayback({ isPlaying: !isPlaying, elapsedSec })}
            aria-label={isPlaying ? 'Pause pop-out stream' : 'Play pop-out stream'}
            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 cursor-pointer studio-smooth"
            style={{
              backgroundColor: 'var(--studio-accent)',
              color: 'var(--studio-accent-ink)',
            }}
          >
            {isPlaying ? <Pause size={13} /> : <Play size={13} className="fill-current" />}
          </button>

          {nextItem && (
            <button
              type="button"
              onClick={handleSkipNext}
              aria-label="Next in queue"
              className="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              <SkipForward size={12} />
            </button>
          )}

          <div className="min-w-0 pl-1">
            <div className="text-[11px] font-medium truncate">{activeItem.title}</div>
            <div
              className="text-[10px] font-mono-tabular"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              {formatTimecode(elapsedSec)}
              {effectiveDuration > 0 ? ` / ${formatTimecode(effectiveDuration)}` : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {activeItem.sourceType !== 'ambient' && (
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute pop-out stream' : 'Mute pop-out stream'}
              className="p-1.5 rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              {muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
