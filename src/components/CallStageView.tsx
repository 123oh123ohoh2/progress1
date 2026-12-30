import { useEffect, useMemo, useRef, useState } from 'react';
import {
  HeadphoneOff,
  Headphones,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  Volume2,
  VolumeX,
  Video,
  VideoOff,
} from 'lucide-react';
import type { ActiveCallState, CallParticipant, MakerProfile } from '../types/studio';
import { formatCallDuration, normalizeCallHandle } from '../utils/callProtocol';
import { MakerAvatar } from './MakerAvatar';

interface StreamVideoProps {
  stream: MediaStream;
  muted?: boolean;
  mirrored?: boolean;
  contain?: boolean;
  className?: string;
  loadingLabel?: string;
}

export function StreamVideo({
  stream,
  muted = false,
  mirrored = false,
  contain = false,
  className = '',
  loadingLabel = 'Connecting video…',
}: StreamVideoProps) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [hasFrame, setHasFrame] = useState(false);
  const [waitSec, setWaitSec] = useState(0);

  const videoTrackIdsKey = stream
    .getVideoTracks()
    .map((t) => `${t.id}:${t.readyState}`)
    .join('|');

  const videoOnlyStream = useMemo(() => {
    const tracks = stream.getVideoTracks().filter((t) => t.readyState !== 'ended');
    if (tracks.length === 0) return null;
    for (const t of tracks) {
      if (!t.enabled) {
        try {
          t.enabled = true;
        } catch {
          // ignore
        }
      }
    }
    return new MediaStream(tracks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stream, videoTrackIdsKey]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !videoOnlyStream) {
      setHasFrame(false);
      setWaitSec(0);
      return;
    }

    el.defaultMuted = muted;
    el.muted = muted;
    if (el.srcObject !== videoOnlyStream) {
      el.srcObject = videoOnlyStream;
      setHasFrame(false);
      setWaitSec(0);
    }

    const startedAt = Date.now();

    const syncFrameState = () => {
      if (el.videoWidth > 0 && el.videoHeight > 0 && el.readyState >= 2) {
        setHasFrame(true);
      }
    };

    const tryPlay = () => {
      el.muted = muted;
      void el.play().catch(() => {});
      syncFrameState();
    };

    tryPlay();

    const handleLoaded = () => {
      tryPlay();
    };
    const handleStalled = () => {
      if (el.videoWidth === 0 || el.readyState < 2) {
        setHasFrame(false);
      }
    };
    el.addEventListener('loadedmetadata', handleLoaded);
    el.addEventListener('loadeddata', handleLoaded);
    el.addEventListener('canplay', handleLoaded);
    el.addEventListener('playing', syncFrameState);
    el.addEventListener('resize', syncFrameState);
    el.addEventListener('waiting', handleStalled);
    el.addEventListener('stalled', handleStalled);

    const tracks = videoOnlyStream.getVideoTracks();
    const handleUnmute = () => {
      tryPlay();
    };
    for (const track of tracks) {
      track.addEventListener('unmute', handleUnmute);
    }

    const frameCheckTimer = window.setInterval(() => {
      if (el.videoWidth > 0 && el.videoHeight > 0) {
        setHasFrame(true);
      } else {
        setWaitSec(Math.floor((Date.now() - startedAt) / 1000));
        if (el.paused) {
          void el.play().catch(() => {});
        }
      }
    }, 350);

    return () => {
      window.clearInterval(frameCheckTimer);
      el.removeEventListener('loadedmetadata', handleLoaded);
      el.removeEventListener('loadeddata', handleLoaded);
      el.removeEventListener('canplay', handleLoaded);
      el.removeEventListener('playing', syncFrameState);
      el.removeEventListener('resize', syncFrameState);
      el.removeEventListener('waiting', handleStalled);
      el.removeEventListener('stalled', handleStalled);
      for (const track of tracks) {
        track.removeEventListener('unmute', handleUnmute);
      }
    };
  }, [videoOnlyStream, muted]);

  const statusText =
    waitSec >= 10
      ? 'Still connecting via relay…'
      : waitSec >= 4
      ? 'Relaying stream…'
      : loadingLabel;

  return (
    <div className="relative w-full h-full overflow-hidden">
      <video
        ref={ref}
        autoPlay
        playsInline
        muted={muted}
        className={`w-full h-full ${contain ? 'object-contain' : 'object-cover'} ${
          mirrored ? '-scale-x-100' : ''
        } ${hasFrame ? 'opacity-100' : 'opacity-0'} transition-opacity duration-200 ${className}`}
      />
      {!hasFrame && (
        <div
          data-testid="stream-loading-indicator"
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 pointer-events-none px-4 text-center"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.06), rgba(13,13,13,0.96) 72%)',
            color: 'rgba(255,255,255,0.82)',
          }}
        >
          <Loader2 size={20} className="animate-spin opacity-85" />
          <span className="text-[11px] font-mono-tabular">{statusText}</span>
        </div>
      )}
    </div>
  );
}

function SpeakingBars({ color }: { color: string }) {
  return (
    <span className="inline-flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
      <span
        className="w-[2px] h-full rounded-full animate-eq-bar"
        style={{ backgroundColor: color, animationDelay: '0ms' }}
      />
      <span
        className="w-[2px] h-full rounded-full animate-eq-bar"
        style={{ backgroundColor: color, animationDelay: '180ms' }}
      />
      <span
        className="w-[2px] h-full rounded-full animate-eq-bar"
        style={{ backgroundColor: color, animationDelay: '340ms' }}
      />
    </span>
  );
}

interface CallStageViewProps {
  call: ActiveCallState;
  participants: CallParticipant[];
  currentUser: MakerProfile;
  makersById: Record<string, MakerProfile>;
  localStream: MediaStream | null;
  screenStream: MediaStream | null;
  remoteStreamsByHandle: Record<string, MediaStream>;
  remoteScreenStreamsByHandle: Record<string, MediaStream>;
  speakingByHandle: Record<string, boolean>;
  callDurationSec: number;
  callVolume?: number;
  onChangeCallVolume?: (volume: number) => void;
  variant?: 'dm-inline' | 'voice-panel' | 'fullscreen';
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onToggleCamera: () => void;
  onToggleScreenShare: () => void;
  onToggleExpand?: () => void;
  onLeave: () => void;
}

export function CallStageView({
  call,
  participants,
  currentUser,
  makersById,
  localStream,
  screenStream,
  remoteStreamsByHandle,
  remoteScreenStreamsByHandle,
  speakingByHandle,
  callDurationSec,
  callVolume = 1,
  onChangeCallVolume,
  variant = 'voice-panel',
  onToggleMute,
  onToggleDeafen,
  onToggleCamera,
  onToggleScreenShare,
  onToggleExpand,
  onLeave,
}: CallStageViewProps) {
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [focusedShareKey, setFocusedShareKey] = useState<string | null>(null);
  const selfKey = normalizeCallHandle(currentUser.handle);

  const makersByLowerHandle = useMemo(() => {
    const map = new Map<string, MakerProfile>();
    for (const m of Object.values(makersById)) {
      map.set(normalizeCallHandle(m.handle), m);
    }
    map.set(selfKey, currentUser);
    return map;
  }, [makersById, selfKey, currentUser]);

  const displayParticipants = useMemo(() => {
    const list: CallParticipant[] = [];
    const seen = new Set<string>();
    for (const p of participants) {
      const k = normalizeCallHandle(p.handle);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      if (k === selfKey) {
        list.push({
          ...p,
          muted: call.muted || call.deafened,
          deafened: call.deafened,
          videoEnabled: call.videoEnabled,
          screenSharing: call.screenSharing,
          speaking: Boolean(speakingByHandle[k]),
        });
      } else {
        list.push({ ...p, speaking: Boolean(speakingByHandle[k]) });
      }
    }
    if (!seen.has(selfKey)) {
      list.unshift({
        id: currentUser.id,
        name: currentUser.name,
        handle: currentUser.handle,
        muted: call.muted || call.deafened,
        deafened: call.deafened,
        videoEnabled: call.videoEnabled,
        screenSharing: call.screenSharing,
        speaking: Boolean(speakingByHandle[selfKey]),
        lastSeenAt: Date.now(),
      });
    }
    return list;
  }, [participants, selfKey, currentUser, call, speakingByHandle]);

  const activeScreenShares = useMemo(() => {
    const shares: {
      key: string;
      handle: string;
      name: string;
      isSelf: boolean;
      stream: MediaStream;
    }[] = [];

    for (const [handleKey, stream] of Object.entries(remoteScreenStreamsByHandle)) {
      if (!stream.getVideoTracks().some((t) => t.readyState === 'live')) continue;
      const participant = displayParticipants.find(
        (p) => normalizeCallHandle(p.handle) === handleKey
      );
      const maker = makersByLowerHandle.get(handleKey);
      shares.push({
        key: handleKey,
        handle: maker?.handle || participant?.handle || handleKey,
        name: maker?.name || participant?.name || `@${handleKey}`,
        isSelf: false,
        stream,
      });
    }

    if (
      call.screenSharing &&
      screenStream &&
      screenStream.getVideoTracks().some((t) => t.readyState === 'live')
    ) {
      shares.push({
        key: selfKey,
        handle: currentUser.handle,
        name: currentUser.name,
        isSelf: true,
        stream: screenStream,
      });
    }

    return shares;
  }, [
    remoteScreenStreamsByHandle,
    call.screenSharing,
    screenStream,
    displayParticipants,
    makersByLowerHandle,
    selfKey,
    currentUser.handle,
    currentUser.name,
  ]);

  const pendingRemoteShare = useMemo(() => {
    if (activeScreenShares.length > 0) return null;
    return (
      displayParticipants.find(
        (p) => normalizeCallHandle(p.handle) !== selfKey && Boolean(p.screenSharing)
      ) ?? null
    );
  }, [activeScreenShares.length, displayParticipants, selfKey]);

  const primaryShare =
    activeScreenShares.find((s) => s.key === focusedShareKey) ??
    activeScreenShares[0] ??
    null;

  const statusText =
    call.status === 'calling'
      ? 'Calling…'
      : call.status === 'ringing'
      ? 'Ringing…'
      : call.status === 'connecting'
      ? 'Connecting…'
      : formatCallDuration(callDurationSec);

  const isExpandedSurface = variant !== 'dm-inline';

  const stageHeightClass =
    variant === 'dm-inline'
      ? primaryShare
        ? 'min-h-[280px] max-h-[430px]'
        : 'min-h-[216px] max-h-[300px]'
      : variant === 'fullscreen'
      ? 'h-full'
      : 'flex-1 min-h-0';

  const gridColsClass =
    displayParticipants.length <= 1
      ? variant === 'dm-inline'
        ? 'grid-cols-1 max-w-sm mx-auto w-full'
        : 'grid-cols-1 max-w-md mx-auto w-full'
      : displayParticipants.length === 2
      ? 'grid-cols-1 sm:grid-cols-2 max-w-3xl mx-auto w-full'
      : displayParticipants.length <= 4
      ? 'grid-cols-2 max-w-4xl mx-auto w-full'
      : 'grid-cols-2 lg:grid-cols-3 max-w-5xl mx-auto w-full';

  return (
    <section
      data-testid={`call-stage-${variant}`}
      aria-label={`Active call: ${call.label}`}
      className={`flex flex-col overflow-hidden ${
        variant === 'dm-inline'
          ? 'border-b'
          : variant === 'fullscreen'
          ? 'w-full h-full rounded-none sm:rounded-3xl border shadow-2xl'
          : 'h-full min-h-0'
      }`}
      style={{
        backgroundColor: 'var(--studio-bg)',
        borderColor: 'var(--studio-border)',
        color: 'var(--studio-ink)',
      }}
    >
      {/* Calm, minimal top bar — Monkeytype clarity + unboxed metadata */}
      <header
        className="px-4 sm:px-5 py-3 flex items-center justify-between gap-4 border-b shrink-0"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="min-w-0 flex items-baseline gap-2.5 flex-wrap">
          <h2
            className={`${
              variant === 'dm-inline' ? 'font-display text-sm' : 'font-serif-editorial text-lg italic'
            } font-semibold truncate tracking-tight`}
            style={{ color: 'var(--studio-ink)' }}
          >
            {call.label}
          </h2>
          <div
            className="text-xs font-mono-tabular flex items-center gap-1.5 whitespace-nowrap"
            style={{ color: 'var(--studio-ink-muted)' }}
          >
            <span>{call.kind === 'voice' ? 'Voice channel' : 'Direct call'}</span>
            <span aria-hidden="true">·</span>
            <span
              style={{
                color:
                  call.status === 'connected'
                    ? 'var(--studio-online)'
                    : 'var(--studio-ink)',
              }}
            >
              {statusText}
            </span>
            <span aria-hidden="true">·</span>
            <span>{displayParticipants.length} here</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onChangeCallVolume && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setVolumeOpen((v) => !v)}
                aria-label="Call volume"
                title={`Volume ${Math.round(callVolume * 100)}%`}
                className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer studio-smooth focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{
                  backgroundColor: volumeOpen
                    ? 'var(--studio-surface-muted)'
                    : 'transparent',
                  color: 'var(--studio-ink-muted)',
                  outlineColor: 'var(--studio-accent)',
                }}
              >
                {call.deafened || callVolume === 0 ? (
                  <VolumeX size={15} />
                ) : (
                  <Volume2 size={15} />
                )}
              </button>

              {volumeOpen && (
                <div
                  className="absolute right-0 top-full mt-2 w-44 p-3 rounded-2xl border shadow-lg z-20 space-y-2"
                  style={{
                    backgroundColor: 'var(--studio-surface)',
                    borderColor: 'var(--studio-border)',
                  }}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                    <span style={{ color: 'var(--studio-ink-muted)' }}>Output</span>
                    <span style={{ color: 'var(--studio-ink)' }}>
                      {Math.round(callVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={callVolume}
                    aria-label="Adjust call output volume"
                    onChange={(e) => onChangeCallVolume(Number(e.target.value))}
                    className="w-full accent-[var(--studio-accent)] cursor-pointer"
                  />
                </div>
              )}
            </div>
          )}

          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              aria-label={variant === 'fullscreen' ? 'Exit fullscreen call' : 'Expand call'}
              title={variant === 'fullscreen' ? 'Exit fullscreen' : 'Expand call'}
              className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer studio-smooth hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: 'var(--studio-surface-muted)',
                color: 'var(--studio-ink)',
                outlineColor: 'var(--studio-accent)',
              }}
            >
              {variant === 'fullscreen' ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
          )}
        </div>
      </header>

      {/* Participant stage — Instagram warmth + crisp matte geometry */}
      <div
        className={`p-4 sm:p-6 flex-1 overflow-y-auto studio-scrollbar flex flex-col ${
          primaryShare ? 'justify-start gap-3' : 'justify-center'
        } ${stageHeightClass}`}
      >
        {primaryShare && (
          <div
            data-testid="call-screen-stage"
            className="w-full max-w-5xl mx-auto rounded-2xl overflow-hidden border bg-[#0d0d0d] relative shrink-0"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <div
              className={
                variant === 'dm-inline'
                  ? 'w-full aspect-video max-h-[235px]'
                  : variant === 'fullscreen'
                  ? 'w-full aspect-video max-h-[54vh]'
                  : 'w-full aspect-video max-h-[380px]'
              }
            >
              <StreamVideo
                stream={primaryShare.stream}
                muted
                contain
                loadingLabel={
                  primaryShare.isSelf
                    ? 'Starting screen share…'
                    : `Loading @${primaryShare.handle}’s screen…`
                }
              />
            </div>

            <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-xs text-[11px] font-medium text-white pointer-events-auto">
                <span
                  className="w-2 h-2 rounded-full animate-pulse shrink-0"
                  style={{ backgroundColor: 'var(--studio-online)' }}
                />
                <MonitorUp size={12} className="shrink-0" />
                <span className="truncate max-w-[200px]">
                  {primaryShare.isSelf
                    ? 'You are sharing your screen'
                    : `@${primaryShare.handle}’s screen`}
                </span>
              </div>

              <div className="flex items-center gap-1.5 pointer-events-auto">
                {activeScreenShares.length > 1 &&
                  activeScreenShares.map((share) => {
                    const selected = share.key === primaryShare.key;
                    return (
                      <button
                        key={share.key}
                        type="button"
                        onClick={() => setFocusedShareKey(share.key)}
                        className="px-2 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-opacity"
                        style={{
                          backgroundColor: selected
                            ? 'var(--studio-online)'
                            : 'rgba(0,0,0,0.68)',
                          color: '#ffffff',
                        }}
                      >
                        {share.isSelf ? 'You' : `@${share.handle}`}
                      </button>
                    );
                  })}

                {primaryShare.isSelf && (
                  <button
                    type="button"
                    onClick={onToggleScreenShare}
                    className="px-2.5 py-1 rounded-full bg-[#cf3a3e] hover:bg-[#b52f33] text-white text-[11px] font-semibold cursor-pointer studio-smooth"
                  >
                    Stop sharing
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {!primaryShare && pendingRemoteShare && (
          <div
            data-testid="call-screen-loading"
            className="w-full max-w-5xl mx-auto rounded-2xl overflow-hidden border bg-[#0d0d0d] relative shrink-0"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <div
              className={`flex flex-col items-center justify-center gap-2.5 text-white/80 ${
                variant === 'dm-inline'
                  ? 'w-full aspect-video max-h-[235px]'
                  : variant === 'fullscreen'
                  ? 'w-full aspect-video max-h-[54vh]'
                  : 'w-full aspect-video max-h-[380px]'
              }`}
              style={{
                background:
                  'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.06), rgba(13,13,13,0.96) 72%)',
              }}
            >
              <Loader2 size={22} className="animate-spin opacity-85" />
              <span className="text-xs font-mono-tabular">
                Loading @{pendingRemoteShare.handle}’s screen…
              </span>
            </div>
          </div>
        )}

        <div className={`grid gap-3 sm:gap-4 ${gridColsClass}`}>
          {displayParticipants.map((participant) => {
            const handleKey = normalizeCallHandle(participant.handle);
            const isSelf = handleKey === selfKey;
            const maker = makersByLowerHandle.get(handleKey);
            const stream = isSelf ? localStream : remoteStreamsByHandle[handleKey];
            const videoTracks = stream ? stream.getVideoTracks() : [];
            const hasLiveVideoTrack = videoTracks.some((t) => t.readyState === 'live');
            const hasUnmutedVideoTrack = videoTracks.some(
              (t) => t.readyState === 'live' && !t.muted
            );
            const hasVideo = isSelf
              ? Boolean(participant.videoEnabled && hasLiveVideoTrack)
              : Boolean(
                  hasLiveVideoTrack && (participant.videoEnabled !== false || hasUnmutedVideoTrack)
                );
            const speaking = Boolean(participant.speaking && !participant.muted);
            const tileBg = maker?.avatarColor || '#666159';

            return (
              <div
                key={handleKey}
                data-testid={`call-tile-${handleKey}`}
                data-speaking={speaking ? 'true' : 'false'}
                className={`relative rounded-2xl overflow-hidden flex flex-col items-center justify-center border transition-[border-color,box-shadow,transform] duration-150 ${
                  variant === 'dm-inline'
                    ? 'aspect-[16/10] min-h-[144px]'
                    : 'aspect-[16/11] min-h-[190px]'
                }`}
                style={{
                  backgroundColor: hasVideo ? '#0d0d0d' : 'var(--studio-surface)',
                  borderColor: speaking ? 'var(--studio-online)' : 'var(--studio-border)',
                  boxShadow: speaking
                    ? '0 0 0 2px color-mix(in srgb, var(--studio-online) 28%, transparent)'
                    : 'none',
                }}
              >
                {hasVideo && stream ? (
                  <>
                    <StreamVideo
                      stream={stream}
                      muted
                      mirrored={isSelf}
                      loadingLabel={isSelf ? 'Starting camera…' : 'Connecting camera…'}
                    />
                    <div
                      className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/30 to-transparent pointer-events-none"
                      aria-hidden="true"
                    />
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center gap-3 p-4">
                    <div
                      className="rounded-full p-1.5 transition-[border-color,background-color] duration-150"
                      style={{
                        border: speaking
                          ? '2px solid var(--studio-online)'
                          : '2px solid transparent',
                        backgroundColor: speaking
                          ? 'color-mix(in srgb, var(--studio-online) 10%, transparent)'
                          : 'transparent',
                      }}
                    >
                      <MakerAvatar
                        maker={
                          maker ?? {
                            id: participant.id,
                            name: participant.name,
                            handle: participant.handle,
                            avatarColor: tileBg,
                            avatarInitials: participant.name.slice(0, 2).toUpperCase(),
                            role: '',
                            bio: '',
                            streakDays: 0,
                            online: true,
                            statusText: '',
                            following: false,
                          }
                        }
                        size={variant === 'dm-inline' ? 'lg' : 'xl'}
                        showListeningRing={false}
                      />
                    </div>
                    {!isSelf && participant.videoEnabled && (
                      <div
                        className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular"
                        style={{ color: 'var(--studio-ink-muted)' }}
                      >
                        <Loader2 size={12} className="animate-spin" />
                        <span>Connecting camera…</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Quiet unboxed participant label & real audio status */}
                <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between gap-2 pointer-events-none">
                  <div
                    className="flex items-center gap-1.5 min-w-0 text-xs font-medium truncate"
                    style={{
                      color: hasVideo ? '#ffffff' : 'var(--studio-ink)',
                    }}
                  >
                    {speaking && (
                      <SpeakingBars
                        color={hasVideo ? '#ffffff' : 'var(--studio-online)'}
                      />
                    )}
                    <span className="truncate">{participant.name}</span>
                    {isSelf && (
                      <span
                        className="font-mono-tabular text-[11px] shrink-0"
                        style={{
                          color: hasVideo
                            ? 'rgba(255,255,255,0.75)'
                            : 'var(--studio-ink-muted)',
                        }}
                      >
                        · You
                      </span>
                    )}
                  </div>

                  {(participant.deafened || participant.muted) && (
                    <span
                      title={participant.deafened ? 'Deafened' : 'Muted'}
                      className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: hasVideo
                          ? 'rgba(0,0,0,0.6)'
                          : 'var(--studio-surface-muted)',
                        color: '#cf3a3e',
                      }}
                    >
                      {participant.deafened ? (
                        <HeadphoneOff size={12} />
                      ) : (
                        <MicOff size={12} />
                      )}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {call.kind === 'dm' && call.status === 'calling' && displayParticipants.length === 1 && (
          <p
            className="text-center text-xs font-mono-tabular mt-4"
            style={{ color: 'var(--studio-ink-muted)' }}
          >
            Ringing {call.partnerName || call.label}…
          </p>
        )}
      </div>

      {/* Discord-crisp control dock inside a calm studio footer */}
      <footer
        className="px-4 py-3 border-t flex items-center justify-center gap-3 sm:gap-4 shrink-0"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
        }}
      >
        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={onToggleMute}
            aria-pressed={call.muted}
            aria-label={call.muted ? 'Unmute microphone' : 'Mute microphone'}
            title={call.muted ? 'Unmute' : 'Mute'}
            className="w-11 h-11 rounded-full border flex items-center justify-center cursor-pointer studio-smooth hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              backgroundColor: call.muted
                ? 'var(--studio-ink)'
                : 'var(--studio-surface-muted)',
              borderColor: call.muted ? 'var(--studio-ink)' : 'var(--studio-border)',
              color: call.muted ? 'var(--studio-surface)' : 'var(--studio-ink)',
              outlineColor: 'var(--studio-accent)',
            }}
          >
            {call.muted ? <MicOff size={17} /> : <Mic size={17} />}
          </button>
          {isExpandedSurface && (
            <span
              className="text-[11px] font-mono-tabular"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              {call.muted ? 'Unmute' : 'Mic'}
            </span>
          )}
        </div>

        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={onToggleDeafen}
            aria-pressed={call.deafened}
            aria-label={call.deafened ? 'Undeafen audio' : 'Deafen audio'}
            title={call.deafened ? 'Undeafen' : 'Deafen'}
            className="w-11 h-11 rounded-full border flex items-center justify-center cursor-pointer studio-smooth hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              backgroundColor: call.deafened
                ? 'var(--studio-ink)'
                : 'var(--studio-surface-muted)',
              borderColor: call.deafened ? 'var(--studio-ink)' : 'var(--studio-border)',
              color: call.deafened ? 'var(--studio-surface)' : 'var(--studio-ink)',
              outlineColor: 'var(--studio-accent)',
            }}
          >
            {call.deafened ? <HeadphoneOff size={17} /> : <Headphones size={17} />}
          </button>
          {isExpandedSurface && (
            <span
              className="text-[11px] font-mono-tabular"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              {call.deafened ? 'Deafened' : 'Audio'}
            </span>
          )}
        </div>

        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={onToggleCamera}
            aria-pressed={call.videoEnabled}
            aria-label={call.videoEnabled ? 'Turn off camera' : 'Turn on camera'}
            title={call.videoEnabled ? 'Stop video' : 'Start video'}
            className="w-11 h-11 rounded-full border flex items-center justify-center cursor-pointer studio-smooth hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              backgroundColor: call.videoEnabled
                ? 'var(--studio-online)'
                : 'var(--studio-surface-muted)',
              borderColor: call.videoEnabled
                ? 'var(--studio-online)'
                : 'var(--studio-border)',
              color: call.videoEnabled ? '#ffffff' : 'var(--studio-ink)',
              outlineColor: 'var(--studio-accent)',
            }}
          >
            {call.videoEnabled ? <Video size={17} /> : <VideoOff size={17} />}
          </button>
          {isExpandedSurface && (
            <span
              className="text-[11px] font-mono-tabular"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              {call.videoEnabled ? 'Stop' : 'Video'}
            </span>
          )}
        </div>

        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={onToggleScreenShare}
            aria-pressed={call.screenSharing}
            aria-label={call.screenSharing ? 'Stop sharing screen' : 'Share screen'}
            title={call.screenSharing ? 'Stop sharing screen' : 'Share screen'}
            className="w-11 h-11 rounded-full border flex items-center justify-center cursor-pointer studio-smooth hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{
              backgroundColor: call.screenSharing
                ? 'var(--studio-online)'
                : 'var(--studio-surface-muted)',
              borderColor: call.screenSharing
                ? 'var(--studio-online)'
                : 'var(--studio-border)',
              color: call.screenSharing ? '#ffffff' : 'var(--studio-ink)',
              outlineColor: 'var(--studio-accent)',
            }}
          >
            {call.screenSharing ? <MonitorOff size={17} /> : <MonitorUp size={17} />}
          </button>
          {isExpandedSurface && (
            <span
              className="text-[11px] font-mono-tabular"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              {call.screenSharing ? 'Stop' : 'Share'}
            </span>
          )}
        </div>

        <div
          className="w-px h-7 mx-1"
          style={{ backgroundColor: 'var(--studio-border)' }}
          aria-hidden="true"
        />

        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={onLeave}
            aria-label="Leave call"
            title="Disconnect"
            className="h-11 px-5 rounded-full bg-[#cf3a3e] hover:bg-[#b52f33] text-white flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer studio-smooth whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{ outlineColor: '#cf3a3e' }}
          >
            <PhoneOff size={15} />
            <span className="hidden sm:inline">Leave</span>
          </button>
          {isExpandedSurface && (
            <span
              className="text-[11px] font-mono-tabular"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              End
            </span>
          )}
        </div>
      </footer>
    </section>
  );
}
