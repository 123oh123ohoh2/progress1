import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  GripHorizontal,
  HeadphoneOff,
  Headphones,
  Maximize2,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Video,
  X,
} from 'lucide-react';
import type {
  ActiveCallState,
  CallParticipant,
  IncomingCall,
  MakerProfile,
} from '../types/studio';
import { formatCallDuration, normalizeCallHandle } from '../utils/callProtocol';
import { CallStageView, StreamVideo } from './CallStageView';
import { MakerAvatar } from './MakerAvatar';

function RemoteAudioTrack({
  stream,
  muted,
  volume,
}: {
  stream: MediaStream;
  muted: boolean;
  volume: number;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioTracksKey = stream
    .getAudioTracks()
    .map((t) => `${t.id}:${t.readyState}`)
    .join('|');

  const audioOnlyStream = useMemo(() => {
    const tracks = stream.getAudioTracks().filter((t) => t.readyState !== 'ended');
    if (tracks.length === 0) return null;
    return new MediaStream(tracks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stream, audioTracksKey]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !audioOnlyStream) return;
    if (el.srcObject !== audioOnlyStream) {
      el.srcObject = audioOnlyStream;
    }
    el.defaultMuted = muted;
    el.muted = muted;
    el.volume = Math.max(0, Math.min(1, volume));
    void el.play().catch(() => {});
  }, [audioOnlyStream, muted, volume]);

  return <audio ref={audioRef} autoPlay playsInline className="hidden" />;
}

interface CallOverlayProps {
  activeCall: ActiveCallState | null;
  incomingCall: IncomingCall | null;
  participants: CallParticipant[];
  currentUser: MakerProfile;
  makersById: Record<string, MakerProfile>;
  localStream: MediaStream | null;
  screenStream: MediaStream | null;
  remoteStreamsByHandle: Record<string, MediaStream>;
  remoteScreenStreamsByHandle: Record<string, MediaStream>;
  speakingByHandle: Record<string, boolean>;
  callDurationSec: number;
  callVolume: number;
  onChangeCallVolume?: (volume: number) => void;
  expandedStageOpen: boolean;
  isViewingCallInline: boolean;
  rightRailOpen?: boolean;
  onAcceptIncoming: (withVideo?: boolean) => void;
  onDeclineIncoming: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onToggleCamera: () => void;
  onToggleScreenShare: () => void;
  onSetExpanded: (open: boolean) => void;
  onLeave: () => void;
  onReturnToCallView: () => void;
}

export function CallOverlay({
  activeCall,
  incomingCall,
  participants,
  currentUser,
  makersById,
  localStream,
  screenStream,
  remoteStreamsByHandle,
  remoteScreenStreamsByHandle,
  speakingByHandle,
  callDurationSec,
  callVolume,
  onChangeCallVolume,
  expandedStageOpen,
  isViewingCallInline,
  rightRailOpen = false,
  onAcceptIncoming,
  onDeclineIncoming,
  onToggleMute,
  onToggleDeafen,
  onToggleCamera,
  onToggleScreenShare,
  onSetExpanded,
  onLeave,
  onReturnToCallView,
}: CallOverlayProps) {
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const pipRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const incomingMaker = incomingCall
    ? makersById[incomingCall.fromId] ||
      Object.values(makersById).find(
        (m) => normalizeCallHandle(m.handle) === normalizeCallHandle(incomingCall.fromHandle)
      )
    : undefined;

  const hasAnyVideo = Boolean(
    activeCall &&
      (activeCall.videoEnabled ||
        activeCall.screenSharing ||
        Object.values(remoteScreenStreamsByHandle).some((s) =>
          s.getVideoTracks().some((t) => t.readyState === 'live')
        ) ||
        Object.values(remoteStreamsByHandle).some((s) =>
          s.getVideoTracks().some((t) => t.readyState === 'live')
        ))
  );
  const showPip = Boolean(activeCall && hasAnyVideo && !expandedStageOpen && !isViewingCallInline);

  const pipVideoStream = (() => {
    if (!activeCall) return null;
    const remoteScreenEntry = Object.entries(remoteScreenStreamsByHandle).find(([, s]) =>
      s.getVideoTracks().some((t) => t.readyState === 'live')
    );
    if (remoteScreenEntry) {
      return {
        stream: remoteScreenEntry[1],
        muted: true,
        mirrored: false,
        contain: true,
        label: `@${remoteScreenEntry[0]}’s screen`,
      };
    }
    const remoteCamEntry = Object.entries(remoteStreamsByHandle).find(([, s]) =>
      s.getVideoTracks().some((t) => t.readyState === 'live')
    );
    if (remoteCamEntry) {
      return {
        stream: remoteCamEntry[1],
        muted: true,
        mirrored: false,
        contain: false,
        label: `@${remoteCamEntry[0]}`,
      };
    }
    if (screenStream && activeCall.screenSharing) {
      return {
        stream: screenStream,
        muted: true,
        mirrored: false,
        contain: true,
        label: 'Your screen',
      };
    }
    if (localStream && activeCall.videoEnabled) {
      return {
        stream: localStream,
        muted: true,
        mirrored: true,
        contain: false,
        label: 'You',
      };
    }
    return null;
  })();

  const handleDragStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const rect = pipRef.current?.getBoundingClientRect();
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
    const rect = pipRef.current?.getBoundingClientRect();
    const w = rect?.width || 276;
    const h = rect?.height || 204;
    setDragPos({
      x: Math.max(12, Math.min(window.innerWidth - w - 12, e.clientX - drag.offsetX)),
      y: Math.max(12, Math.min(window.innerHeight - h - 12, e.clientY - drag.offsetY)),
    });
  };

  const handleDragEnd = () => {
    dragStateRef.current = null;
  };

  return (
    <>
      {/* Persistent Remote Audio Tracks — remain mounted across all views */}
      {activeCall &&
        Object.entries(remoteStreamsByHandle).map(([handleKey, stream]) => (
          <RemoteAudioTrack
            key={handleKey}
            stream={stream}
            muted={activeCall.deafened}
            volume={callVolume}
          />
        ))}
      {activeCall &&
        Object.entries(remoteScreenStreamsByHandle)
          .filter(([, stream]) => stream.getAudioTracks().length > 0)
          .map(([handleKey, stream]) => (
            <RemoteAudioTrack
              key={`screen-${handleKey}`}
              stream={stream}
              muted={activeCall.deafened}
              volume={callVolume}
            />
          ))}

      {/* Incoming Call Dialog — theme-native editorial card */}
      {incomingCall && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={`Incoming ${incomingCall.video ? 'video' : 'voice'} call from ${incomingCall.fromName}`}
          className="fixed top-5 left-1/2 -translate-x-1/2 z-[70] w-[min(328px,calc(100vw-24px))] rounded-3xl border shadow-2xl p-6 animate-modal-enter"
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
            color: 'var(--studio-ink)',
          }}
        >
          <div className="flex flex-col items-center text-center">
            <div
              className="rounded-full p-1.5 mb-3"
              style={{
                border: '2px solid var(--studio-online)',
                backgroundColor: 'color-mix(in srgb, var(--studio-online) 8%, transparent)',
              }}
            >
              <MakerAvatar
                maker={
                  incomingMaker ?? {
                    id: incomingCall.fromId,
                    name: incomingCall.fromName,
                    handle: incomingCall.fromHandle,
                    avatarColor: '#666159',
                    avatarInitials: incomingCall.fromName.slice(0, 2).toUpperCase(),
                    role: '',
                    bio: '',
                    streakDays: 0,
                    online: true,
                    statusText: '',
                    following: false,
                  }
                }
                size="lg"
                showListeningRing={false}
              />
            </div>

            <div className="font-serif-editorial italic text-xl font-semibold truncate max-w-full">
              {incomingCall.fromName}
            </div>
            <div
              className="text-xs font-mono-tabular mt-1"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              Incoming {incomingCall.video ? 'video' : 'voice'} call · @{incomingCall.fromHandle}
            </div>

            <div className="flex items-center justify-center gap-2.5 mt-5 w-full">
              <button
                type="button"
                onClick={onDeclineIncoming}
                aria-label="Decline call"
                className="flex-1 h-10 rounded-full bg-[#cf3a3e] hover:bg-[#b52f33] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer studio-smooth whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{ outlineColor: '#cf3a3e' }}
              >
                <PhoneOff size={14} />
                <span>Decline</span>
              </button>

              {!incomingCall.video && (
                <button
                  type="button"
                  onClick={() => onAcceptIncoming(true)}
                  aria-label="Accept with video"
                  title="Join with video"
                  className="w-10 h-10 rounded-full border flex items-center justify-center cursor-pointer studio-smooth shrink-0 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{
                    backgroundColor: 'var(--studio-surface-muted)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-ink)',
                    outlineColor: 'var(--studio-accent)',
                  }}
                >
                  <Video size={15} />
                </button>
              )}

              <button
                type="button"
                onClick={() => onAcceptIncoming(incomingCall.video)}
                aria-label="Accept call"
                className="flex-1 h-10 rounded-full text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer studio-smooth hover:opacity-90 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{
                  backgroundColor: 'var(--studio-online)',
                  outlineColor: 'var(--studio-online)',
                }}
              >
                <Phone size={14} />
                <span>Answer</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Expanded Call Stage */}
      {activeCall && expandedStageOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Fullscreen call: ${activeCall.label}`}
          className="fixed inset-0 z-[65] bg-black/55 backdrop-blur-xs p-0 sm:p-6 flex items-center justify-center"
        >
          <div className="w-full h-full max-w-6xl max-h-[820px] relative">
            <CallStageView
              call={activeCall}
              participants={participants}
              currentUser={currentUser}
              makersById={makersById}
              localStream={localStream}
              screenStream={screenStream}
              remoteStreamsByHandle={remoteStreamsByHandle}
              remoteScreenStreamsByHandle={remoteScreenStreamsByHandle}
              speakingByHandle={speakingByHandle}
              callDurationSec={callDurationSec}
              callVolume={callVolume}
              onChangeCallVolume={onChangeCallVolume}
              variant="fullscreen"
              onToggleMute={onToggleMute}
              onToggleDeafen={onToggleDeafen}
              onToggleCamera={onToggleCamera}
              onToggleScreenShare={onToggleScreenShare}
              onToggleExpand={() => onSetExpanded(false)}
              onLeave={onLeave}
            />
          </div>
        </div>
      )}

      {/* Draggable Floating Camera Mini PiP */}
      {showPip && activeCall && pipVideoStream && (
        <div
          ref={pipRef}
          style={{
            ...(dragPos ? { left: dragPos.x, top: dragPos.y } : {}),
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
            color: 'var(--studio-ink)',
          }}
          className={`fixed z-[55] w-[276px] rounded-2xl overflow-hidden border shadow-2xl ${
            dragPos
              ? ''
              : rightRailOpen
              ? 'bottom-5 right-5 xl:right-[236px]'
              : 'bottom-5 right-5'
          }`}
        >
          <div
            onPointerDown={handleDragStart}
            onPointerMove={handleDragMove}
            onPointerUp={handleDragEnd}
            onPointerCancel={handleDragEnd}
            className="px-3 py-2 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing select-none border-b"
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div className="flex items-center gap-1.5 min-w-0 text-xs">
              <GripHorizontal
                size={13}
                className="shrink-0"
                style={{ color: 'var(--studio-ink-muted)' }}
              />
              <span className="font-medium truncate">{activeCall.label}</span>
              <span
                className="font-mono-tabular text-[11px] shrink-0"
                style={{ color: 'var(--studio-online)' }}
              >
                {formatCallDuration(callDurationSec)}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onReturnToCallView}
                aria-label="Return to call"
                title="Expand call"
                className="w-6 h-6 rounded-full flex items-center justify-center cursor-pointer studio-smooth hover:opacity-75"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                <Maximize2 size={12} />
              </button>
              <button
                type="button"
                onClick={onLeave}
                aria-label="Close and leave call"
                title="Disconnect"
                className="w-6 h-6 rounded-full flex items-center justify-center cursor-pointer studio-smooth hover:bg-[#cf3a3e] hover:text-white"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                <X size={12} />
              </button>
            </div>
          </div>

          <div className="relative aspect-video bg-[#0d0d0d]">
            <StreamVideo
              stream={pipVideoStream.stream}
              muted={pipVideoStream.muted}
              mirrored={pipVideoStream.mirrored}
              contain={pipVideoStream.contain}
            />
            <div
              className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/70 to-transparent pointer-events-none"
              aria-hidden="true"
            />
            <span className="absolute bottom-1.5 left-2.5 text-[11px] font-medium text-white">
              {pipVideoStream.label}
            </span>
          </div>

          <div
            className="px-3 py-2 flex items-center justify-center gap-2 border-t"
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={activeCall.muted ? 'Unmute' : 'Mute'}
              className="w-8 h-8 rounded-full border flex items-center justify-center cursor-pointer studio-smooth hover:opacity-85"
              style={{
                backgroundColor: activeCall.muted
                  ? 'var(--studio-ink)'
                  : 'var(--studio-surface-muted)',
                borderColor: activeCall.muted ? 'var(--studio-ink)' : 'var(--studio-border)',
                color: activeCall.muted ? 'var(--studio-surface)' : 'var(--studio-ink)',
              }}
            >
              {activeCall.muted ? <MicOff size={13} /> : <Mic size={13} />}
            </button>
            <button
              type="button"
              onClick={onToggleDeafen}
              aria-label={activeCall.deafened ? 'Undeafen' : 'Deafen'}
              className="w-8 h-8 rounded-full border flex items-center justify-center cursor-pointer studio-smooth hover:opacity-85"
              style={{
                backgroundColor: activeCall.deafened
                  ? 'var(--studio-ink)'
                  : 'var(--studio-surface-muted)',
                borderColor: activeCall.deafened ? 'var(--studio-ink)' : 'var(--studio-border)',
                color: activeCall.deafened ? 'var(--studio-surface)' : 'var(--studio-ink)',
              }}
            >
              {activeCall.deafened ? <HeadphoneOff size={13} /> : <Headphones size={13} />}
            </button>
            <button
              type="button"
              onClick={onLeave}
              aria-label="Leave call"
              className="w-8 h-8 rounded-full bg-[#cf3a3e] hover:bg-[#b52f33] text-white flex items-center justify-center cursor-pointer studio-smooth"
            >
              <PhoneOff size={13} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
