import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createChatWebSocket,
  fetchRoomMessages,
  getAuthToken,
  sendChatMessageRest,
} from '../services/progressApi';
import type {
  ActiveCallState,
  CallKind,
  CallLogData,
  CallParticipant,
  CallSignalEvent,
  IncomingCall,
  MakerProfile,
} from '../types/studio';
import type { BackendChatMessage, BackendUser } from '../utils/backendAdapter';
import {
  CALL_INVITE_TTL_MS,
  CALL_LOBBY_ROOM,
  CALL_PARTICIPANT_TTL_MS,
  CALL_SPEAKING_RMS_THRESHOLD,
  RTC_CONFIGURATION,
  VOICE_CHANNELS,
  buildCallInboxRoomId,
  buildCallRoomId,
  buildDmCallId,
  computeAudioLevelRms,
  decodeCallSignal,
  describeMediaError,
  encodeCallSignal,
  isPolitePeer,
  makeCallEventId,
  normalizeCallHandle,
  normalizeCallId,
  pruneStaleCallParticipants,
  reconcileCallParticipants,
  resolveCallEventTimestamp,
} from '../utils/callProtocol';
import {
  playCallDeafenSound,
  playCallJoinSound,
  playCallLeaveSound,
  playCallMuteSound,
  playCallRingInSound,
  playCallRingOutSound,
  playCallUndeafenSound,
  playCallUnmuteSound,
} from '../utils/soundEffects';

const CALL_BROADCAST_CHANNEL = 'progress:calls:v1';
const HEARTBEAT_MS = 18_000;
const LOBBY_POLL_MS = 16_000;
const INBOX_POLL_MS = 4_000;
const ACTIVE_ROOM_POLL_MS = 3_500;
const SPEAKING_SAMPLE_MS = 110;
const OUTGOING_RING_TIMEOUT_MS = 40_000;

interface PeerEntry {
  pc: RTCPeerConnection;
  makingOffer: boolean;
  ignoreOffer: boolean;
  pendingIce: RTCIceCandidateInit[];
}

interface AnalyzerEntry {
  ctx: AudioContext;
  analyser: AnalyserNode;
  source: MediaStreamAudioSourceNode;
  data: Uint8Array<ArrayBuffer>;
}

interface UseVoiceCallOptions {
  currentUser: MakerProfile;
  liveUser: BackendUser | null;
  onToast: (message: string) => void;
  onNavigateToCall?: (call: ActiveCallState) => void;
  onEmitCallLog?: (log: CallLogData, partnerHandle: string) => void;
}

export function useVoiceCall({
  currentUser,
  liveUser,
  onToast,
  onNavigateToCall,
  onEmitCallLog,
}: UseVoiceCallOptions) {
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null);
  const [participantsByCallId, setParticipantsByCallId] = useState<
    Record<string, CallParticipant[]>
  >({});
  const [metaByCallId, setMetaByCallId] = useState<
    Record<string, { kind: CallKind; label: string }>
  >(() =>
    Object.fromEntries(
      VOICE_CHANNELS.map((vc) => [vc.id, { kind: 'voice' as const, label: vc.name }])
    )
  );
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [remoteStreamsByHandle, setRemoteStreamsByHandle] = useState<
    Record<string, MediaStream>
  >({});
  const [remoteScreenStreamsByHandle, setRemoteScreenStreamsByHandle] = useState<
    Record<string, MediaStream>
  >({});
  const [speakingByHandle, setSpeakingByHandle] = useState<Record<string, boolean>>({});
  const [callDurationSec, setCallDurationSec] = useState<number>(0);
  const [callVolume, setCallVolume] = useState<number>(1);
  const [expandedStageOpen, setExpandedStageOpen] = useState<boolean>(false);

  const activeCallRef = useRef<ActiveCallState | null>(null);
  const incomingCallRef = useRef<IncomingCall | null>(null);
  const currentUserRef = useRef(currentUser);
  const liveUserRef = useRef(liveUser);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Record<string, PeerEntry>>({});
  const analyzersRef = useRef<Record<string, AnalyzerEntry>>({});
  const bcRef = useRef<BroadcastChannel | null>(null);
  const callWsRef = useRef<WebSocket | null>(null);
  const inboxWsRef = useRef<WebSocket | null>(null);
  const seenEventsRef = useRef<Set<string>>(new Set());
  const participantTsRef = useRef<Record<string, Record<string, number>>>({});
  const lastSignaledAtRef = useRef<number>(0);
  const remoteStreamScreenIdsRef = useRef<Record<string, Set<string>>>({});
  const remoteStreamsRef = useRef<Record<string, MediaStream>>({});
  const screenSendersRef = useRef<WeakSet<RTCRtpSender>>(new WeakSet());
  const mutedBeforeDeafenRef = useRef<boolean>(false);
  const callWsRoomRef = useRef<string | null>(null);
  const onEmitCallLogRef = useRef(onEmitCallLog);
  onEmitCallLogRef.current = onEmitCallLog;
  const dmCallMetaRef = useRef<{
    callId: string;
    callerHandle: string;
    callerName: string;
    calleeHandle: string;
    calleeName: string;
    video: boolean;
    attemptId: number;
  } | null>(null);
  const loggedOutcomesRef = useRef<Set<string>>(new Set());
  const emitCallLogOnce = useCallback((log: CallLogData, partnerHandle: string, attemptKey?: string) => {
    const dedupeKey = `${log.callId}:${attemptKey || log.ts}:${log.outcome}`;
    if (loggedOutcomesRef.current.has(dedupeKey)) return;
    loggedOutcomesRef.current.add(dedupeKey);
    if (loggedOutcomesRef.current.size > 300) {
      const oldest = loggedOutcomesRef.current.values().next().value;
      if (oldest) loggedOutcomesRef.current.delete(oldest);
    }
    onEmitCallLogRef.current?.(log, partnerHandle);
  }, []);
  const participantsByCallIdRef = useRef<Record<string, CallParticipant[]>>({});
  participantsByCallIdRef.current = participantsByCallId;

  activeCallRef.current = activeCall;
  incomingCallRef.current = incomingCall;
  currentUserRef.current = currentUser;
  liveUserRef.current = liveUser;
  localStreamRef.current = localStream;
  screenStreamRef.current = screenStream;
  remoteStreamsRef.current = remoteStreamsByHandle;

  const markEventSeen = useCallback((eventId: string): boolean => {
    if (!eventId) return false;
    if (seenEventsRef.current.has(eventId)) return true;
    seenEventsRef.current.add(eventId);
    if (seenEventsRef.current.size > 1500) {
      const oldest = seenEventsRef.current.values().next().value;
      if (oldest) seenEventsRef.current.delete(oldest);
    }
    return false;
  }, []);

  const postSignalToRoom = useCallback(async (roomId: string, event: CallSignalEvent) => {
    if (!liveUserRef.current || !getAuthToken()) return;
    const encoded = encodeCallSignal(event);
    const activeWs = callWsRef.current;
    if (
      activeWs &&
      activeWs.readyState === WebSocket.OPEN &&
      callWsRoomRef.current === roomId
    ) {
      try {
        activeWs.send(
          JSON.stringify({
            type: 'send',
            room: roomId,
            author: liveUserRef.current.username,
            body: encoded,
            replyTo: null,
          })
        );
        return;
      } catch {
        // Fall through to HTTP REST
      }
    }
    try {
      await sendChatMessageRest({
        room: roomId,
        author: liveUserRef.current.username,
        body: encoded,
      });
    } catch {
      // Transient failure — BroadcastChannel/WS may still deliver
    }
  }, []);

  const dispatchSignal = useCallback(
    (
      event: CallSignalEvent,
      options?: { roomId?: string; toInboxHandle?: string; alsoToLobby?: boolean }
    ) => {
      markEventSeen(event.eventId);
      try {
        bcRef.current?.postMessage(event);
      } catch {
        // Ignore BroadcastChannel errors
      }

      const targetRoom = options?.roomId || buildCallRoomId(event.callId);
      const isLive = Boolean(liveUserRef.current && getAuthToken());
      if (isLive) {
        if (options?.roomId !== undefined || !options?.toInboxHandle) {
          void postSignalToRoom(targetRoom, event);
        }
        if (options?.toInboxHandle) {
          void postSignalToRoom(buildCallInboxRoomId(options.toInboxHandle), event);
        }
        if (options?.alsoToLobby) {
          void postSignalToRoom(CALL_LOBBY_ROOM, event);
        }
      }
    },
    [markEventSeen, postSignalToRoom]
  );

  const buildLocalParticipant = useCallback(
    (callState: ActiveCallState): CallParticipant => {
      const u = currentUserRef.current;
      return {
        id: u.id,
        name: u.name,
        handle: u.handle,
        muted: callState.muted || callState.deafened,
        deafened: callState.deafened,
        videoEnabled: callState.videoEnabled,
        screenSharing: callState.screenSharing,
        screenStreamId: callState.screenSharing ? screenStreamRef.current?.id : undefined,
        speaking: false,
        lastSeenAt: Date.now(),
      };
    },
    []
  );

  // Stop & clean up a single audio analyzer
  const stopAnalyzer = useCallback((key: string) => {
    const entry = analyzersRef.current[key];
    if (!entry) return;
    try {
      entry.source.disconnect();
      entry.analyser.disconnect();
      void entry.ctx.close().catch(() => {});
    } catch {
      // ignore
    }
    delete analyzersRef.current[key];
  }, []);

  const startAnalyzerForStream = useCallback(
    (handleKey: string, stream: MediaStream) => {
      if (typeof window === 'undefined') return;
      if (stream.getAudioTracks().length === 0) {
        stopAnalyzer(handleKey);
        return;
      }
      stopAnalyzer(handleKey);
      const AudioCtxClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxClass) return;
      try {
        const ctx = new AudioCtxClass();
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        const source = ctx.createMediaStreamSource(stream);
        source.connect(analyser);
        const data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        analyzersRef.current[handleKey] = { ctx, analyser, source, data };
      } catch {
        // Ignore AudioContext restriction errors
      }
    },
    [stopAnalyzer]
  );

  const closePeer = useCallback(
    (remoteHandle: string) => {
      const key = normalizeCallHandle(remoteHandle);
      const entry = peersRef.current[key];
      if (entry) {
        try {
          entry.pc.onicecandidate = null;
          entry.pc.ontrack = null;
          entry.pc.onnegotiationneeded = null;
          entry.pc.onconnectionstatechange = null;
          entry.pc.close();
        } catch {
          // ignore
        }
        delete peersRef.current[key];
      }
      delete remoteStreamScreenIdsRef.current[key];
      stopAnalyzer(key);
      setRemoteStreamsByHandle((prev) => {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setRemoteScreenStreamsByHandle((prev) => {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      setSpeakingByHandle((prev) => {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
    },
    [stopAnalyzer]
  );

  const closeAllPeers = useCallback(() => {
    for (const key of Object.keys(peersRef.current)) {
      closePeer(key);
    }
  }, [closePeer]);

  const stopLocalMedia = useCallback(() => {
    const camStream = localStreamRef.current;
    if (camStream) {
      camStream.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      setLocalStream(null);
    }
    const scrStream = screenStreamRef.current;
    if (scrStream) {
      scrStream.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setScreenStream(null);
    }
    const selfKey = normalizeCallHandle(currentUserRef.current.handle);
    stopAnalyzer(selfKey);
  }, [stopAnalyzer]);

  const attachLocalTracksToPeer = useCallback((pc: RTCPeerConnection) => {
    const existingTrackIds = new Set(
      pc
        .getSenders()
        .map((s) => s.track?.id)
        .filter((id): id is string => Boolean(id))
    );
    const local = localStreamRef.current;
    if (local) {
      for (const track of local.getTracks()) {
        if (!existingTrackIds.has(track.id)) {
          try {
            pc.addTrack(track, local);
            existingTrackIds.add(track.id);
          } catch {
            // ignore duplicate track errors
          }
        }
      }
    }
    const screen = screenStreamRef.current;
    if (screen) {
      for (const track of screen.getTracks()) {
        if (!existingTrackIds.has(track.id)) {
          try {
            const sender = pc.addTrack(track, screen);
            screenSendersRef.current.add(sender);
            existingTrackIds.add(track.id);
          } catch {
            // ignore duplicate track errors
          }
        }
      }
    }
  }, []);

  const ensurePeerConnection = useCallback(
    (remoteHandle: string): PeerEntry | null => {
      const key = normalizeCallHandle(remoteHandle);
      const myKey = normalizeCallHandle(currentUserRef.current.handle);
      if (!key || key === myKey) return null;
      const currentCall = activeCallRef.current;
      if (!currentCall) return null;
      if (typeof RTCPeerConnection === 'undefined') return null;

      const existing = peersRef.current[key];
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIGURATION);
      const entry: PeerEntry = {
        pc,
        makingOffer: false,
        ignoreOffer: false,
        pendingIce: [],
      };
      peersRef.current[key] = entry;

      attachLocalTracksToPeer(pc);

      // Ensure listen-only peers (no local mic) still negotiate inbound audio cleanly
      const hasAudioTrack = Boolean(localStreamRef.current?.getAudioTracks().length);
      if (!hasAudioTrack) {
        try {
          pc.addTransceiver('audio', { direction: 'recvonly' });
        } catch {
          // ignore transceiver errors
        }
      }

      pc.onicecandidate = (ev) => {
        if (!ev.candidate || !activeCallRef.current) return;
        dispatchSignal(
          {
            type: 'ice',
            eventId: makeCallEventId('ice'),
            callId: activeCallRef.current.callId,
            fromHandle: currentUserRef.current.handle,
            toHandle: key,
            candidate: {
              candidate: ev.candidate.candidate,
              sdpMid: ev.candidate.sdpMid,
              sdpMLineIndex: ev.candidate.sdpMLineIndex,
              usernameFragment: ev.candidate.usernameFragment,
            },
            ts: Date.now(),
          },
          { roomId: activeCallRef.current.roomId }
        );
      };

      pc.ontrack = (ev) => {
        const inboundStream = ev.streams[0] || new MediaStream([ev.track]);
        const activeNow = activeCallRef.current;
        const remoteParticipant = activeNow
          ? (participantsByCallIdRef.current[activeNow.callId] || []).find(
              (p) => normalizeCallHandle(p.handle) === key
            )
          : undefined;
        const trackLabel = (ev.track.label || '').toLowerCase();
        const knownScreenIds = remoteStreamScreenIdsRef.current[key];
        const matchesParticipantScreenId = Boolean(
          remoteParticipant?.screenStreamId &&
            inboundStream.id === remoteParticipant.screenStreamId
        );
        const matchesExistingScreenStream = Boolean(knownScreenIds?.has(inboundStream.id));
        const looksLikeScreenByLabel =
          ev.track.kind === 'video' &&
          (trackLabel.includes('screen') ||
            trackLabel.includes('window') ||
            trackLabel.includes('tab') ||
            trackLabel.includes('display') ||
            trackLabel.includes('monitor'));
        const looksLikeScreenByState =
          ev.track.kind === 'video' &&
          Boolean(remoteParticipant?.screenSharing) &&
          (!remoteParticipant?.videoEnabled ||
            Boolean(
              remoteStreamsRef.current[key] &&
                remoteStreamsRef.current[key].id !== inboundStream.id
            ));
        const looksLikeSecondVideoStream =
          ev.track.kind === 'video' &&
          Boolean(
            remoteStreamsRef.current[key] &&
              remoteStreamsRef.current[key].id !== inboundStream.id &&
              remoteStreamsRef.current[key].getVideoTracks().some((t) => t.readyState === 'live')
          );

        const looksLikeScreen =
          matchesParticipantScreenId ||
          matchesExistingScreenStream ||
          looksLikeScreenByLabel ||
          looksLikeScreenByState ||
          looksLikeSecondVideoStream;

        if (looksLikeScreen) {
          if (!remoteStreamScreenIdsRef.current[key]) {
            remoteStreamScreenIdsRef.current[key] = new Set();
          }
          remoteStreamScreenIdsRef.current[key].add(inboundStream.id);
          setRemoteScreenStreamsByHandle((prev) => ({
            ...prev,
            [key]: new MediaStream(inboundStream.getTracks()),
          }));
          ev.track.onended = () => {
            setRemoteScreenStreamsByHandle((prev) => {
              const curr = prev[key];
              if (!curr) return prev;
              const remaining = curr.getTracks().filter((t) => t.id !== ev.track.id);
              if (remaining.some((t) => t.kind === 'video' && t.readyState === 'live')) {
                return { ...prev, [key]: new MediaStream(remaining) };
              }
              const next = { ...prev };
              delete next[key];
              return next;
            });
          };
          return;
        }

        setRemoteStreamsByHandle((prev) => ({
          ...prev,
          [key]: new MediaStream(inboundStream.getTracks()),
        }));
        if (ev.track.kind === 'audio') {
          startAnalyzerForStream(key, inboundStream);
        }
        ev.track.onended = () => {
          if (ev.track.kind === 'video') {
            setRemoteStreamsByHandle((prev) => {
              const s = prev[key];
              if (!s) return prev;
              return { ...prev, [key]: new MediaStream(s.getTracks().filter((t) => t.id !== ev.track.id)) };
            });
          }
        };
      };

      pc.onnegotiationneeded = async () => {
        const active = activeCallRef.current;
        if (!active) return;
        try {
          entry.makingOffer = true;
          await pc.setLocalDescription();
          if (pc.localDescription && pc.localDescription.type === 'offer') {
            dispatchSignal(
              {
                type: 'offer',
                eventId: makeCallEventId('off'),
                callId: active.callId,
                fromHandle: currentUserRef.current.handle,
                toHandle: key,
                sdp: { type: 'offer', sdp: pc.localDescription.sdp || '' },
                ts: Date.now(),
              },
              { roomId: active.roomId }
            );
          }
        } catch {
          // Ignore negotiation race errors
        } finally {
          entry.makingOffer = false;
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setActiveCall((prev) =>
            prev
              ? {
                  ...prev,
                  status: 'connected',
                  startedAt: prev.startedAt ?? Date.now(),
                }
              : prev
          );
        } else if (pc.connectionState === 'failed') {
          try {
            pc.restartIce();
          } catch {
            // ignore
          }
        }
      };

      return entry;
    },
    [attachLocalTracksToPeer, dispatchSignal, startAnalyzerForStream]
  );

  const isFeaturePolicyBlocked = useCallback(
    (feature: 'microphone' | 'camera' | 'display-capture'): boolean => {
      if (typeof document === 'undefined') return false;
      const doc = document as Document & {
        featurePolicy?: { allowsFeature?: (name: string) => boolean };
        permissionsPolicy?: { allowsFeature?: (name: string) => boolean };
      };
      const policy = doc.permissionsPolicy ?? doc.featurePolicy;
      if (!policy?.allowsFeature) return false;
      try {
        return policy.allowsFeature(feature) === false;
      } catch {
        return false;
      }
    },
    []
  );

  const queryMediaPermissionState = useCallback(
    async (feature: 'microphone' | 'camera'): Promise<'granted' | 'denied' | 'prompt' | 'unknown'> => {
      if (isFeaturePolicyBlocked(feature)) return 'denied';
      if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
        try {
          const status = await navigator.permissions.query({
            name: feature as PermissionName,
          });
          if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
            return status.state;
          }
        } catch {
          // Fall through to enumerateDevices check
        }
      }
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.enumerateDevices) {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const targetKind = feature === 'microphone' ? 'audioinput' : 'videoinput';
          const hasLabel = devices.some((d) => d.kind === targetKind && Boolean(d.label));
          if (hasLabel) return 'granted';
        } catch {
          // Ignore enumerateDevices errors
        }
      }
      return 'unknown';
    },
    [isFeaturePolicyBlocked]
  );

  const acquireUserMedia = useCallback(
    async (withVideo: boolean): Promise<{ stream: MediaStream | null; notice: string | null }> => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        const frameBlocked = isFeaturePolicyBlocked('microphone');
        return {
          stream: null,
          notice: frameBlocked
            ? describeMediaError(null, withVideo ? 'audio-video' : 'audio', { frameBlocked: true })
            : 'Microphone unavailable in this browser (HTTPS required) — joined in listen-only mode.',
        };
      }

      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      };
      const videoConstraints: MediaTrackConstraints = {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: 'user',
      };

      const requestWithFallback = async (
        constraints: MediaStreamConstraints
      ): Promise<MediaStream> => {
        try {
          return await navigator.mediaDevices.getUserMedia(constraints);
        } catch (err) {
          const name = err && typeof err === 'object' ? (err as { name?: string }).name : '';
          if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
            return navigator.mediaDevices.getUserMedia({
              audio: Boolean(constraints.audio),
              video: Boolean(constraints.video),
            });
          }
          throw err;
        }
      };

      try {
        const stream = await requestWithFallback({
          audio: audioConstraints,
          video: withVideo ? videoConstraints : false,
        });
        return { stream, notice: null };
      } catch (err) {
        const errName = err && typeof err === 'object' ? (err as { name?: string }).name : 'Error';
        const errMsg = err && typeof err === 'object' ? (err as { message?: string }).message : '';
        console.warn('[call] getUserMedia failed:', errName, errMsg);

        if (withVideo) {
          try {
            const audioOnly = await requestWithFallback({
              audio: audioConstraints,
              video: false,
            });
            return {
              stream: audioOnly,
              notice: describeMediaError(err, 'video', {
                frameBlocked: isFeaturePolicyBlocked('camera'),
                isFallbackAudioOnly: true,
              }),
            };
          } catch (audioErr) {
            const audioErrName =
              audioErr && typeof audioErr === 'object'
                ? (audioErr as { name?: string }).name
                : 'Error';
            const audioErrMsg =
              audioErr && typeof audioErr === 'object'
                ? (audioErr as { message?: string }).message
                : '';
            console.warn('[call] audio-only fallback failed:', audioErrName, audioErrMsg);
            return {
              stream: null,
              notice: describeMediaError(audioErr, 'audio-video', {
                frameBlocked:
                  isFeaturePolicyBlocked('microphone') || isFeaturePolicyBlocked('camera'),
              }),
            };
          }
        }

        return {
          stream: null,
          notice: describeMediaError(err, 'audio', {
            frameBlocked: isFeaturePolicyBlocked('microphone'),
          }),
        };
      }
    },
    [isFeaturePolicyBlocked]
  );

  const applyParticipantEvent = useCallback(
    (
      callId: string,
      kind: CallKind,
      label: string,
      eventTs: number,
      source: 'local' | 'remote' | 'history',
      participant?: CallParticipant,
      leavingHandle?: string
    ) => {
      const normalizedId = normalizeCallId(callId);
      if (!normalizedId) return;
      const now = Date.now();
      setMetaByCallId((prev) => {
        const existing = prev[normalizedId];
        if (existing && existing.label === label && existing.kind === kind) return prev;
        return { ...prev, [normalizedId]: { kind, label: label || existing?.label || 'Call' } };
      });
      setParticipantsByCallId((prev) => {
        const existingList = prev[normalizedId] || [];
        const res = reconcileCallParticipants({
          existing: existingList,
          lastEventTsByHandle: participantTsRef.current[normalizedId] || {},
          participant,
          leavingHandle,
          eventTs,
          source,
          nowMs: now,
          ttlMs: CALL_PARTICIPANT_TTL_MS,
        });
        participantTsRef.current[normalizedId] = res.lastEventTsByHandle;
        if (!res.applied && res.participants.length === existingList.length) {
          return prev;
        }
        const next = { ...prev, [normalizedId]: res.participants };
        // Remove joining participant from other calls so they only appear in one active room
        if (!leavingHandle && participant?.handle) {
          const handleKey = normalizeCallHandle(participant.handle);
          for (const otherId of Object.keys(next)) {
            if (otherId !== normalizedId && next[otherId]) {
              const filtered = next[otherId].filter(
                (p) => normalizeCallHandle(p.handle) !== handleKey
              );
              if (filtered.length !== next[otherId].length) {
                next[otherId] = filtered;
              }
            }
          }
        }
        return next;
      });
    },
    []
  );

  const handleIncomingSignal = useCallback(
    async (
      event: CallSignalEvent,
      source: 'remote' | 'history',
      messageTimeIso?: string | null
    ) => {
      if (markEventSeen(event.eventId)) return;
      const myHandle = normalizeCallHandle(currentUserRef.current.handle);
      const now = Date.now();
      const eventTs = resolveCallEventTimestamp(event.ts, messageTimeIso, now);
      const callId = normalizeCallId(event.callId);

      if (event.type === 'invite') {
        const target = normalizeCallHandle(event.toHandle);
        if (!myHandle || target !== myHandle) return;
        if (normalizeCallHandle(event.fromHandle) === myHandle) return;
        if (now - eventTs > CALL_INVITE_TTL_MS) return;

        // If already in a call with someone else, reply busy
        if (activeCallRef.current && activeCallRef.current.callId !== callId) {
          dispatchSignal(
            {
              type: 'decline',
              eventId: makeCallEventId('dec'),
              callId,
              fromHandle: currentUserRef.current.handle,
              reason: 'busy',
              ts: now,
            },
            { toInboxHandle: event.fromHandle }
          );
          emitCallLogOnce(
            {
              callId,
              outcome: 'busy',
              video: Boolean(event.video),
              callerHandle: event.fromHandle,
              callerName: event.fromName,
              calleeHandle: currentUserRef.current.handle,
              calleeName: currentUserRef.current.name,
              ts: now,
            },
            event.fromHandle,
            String(event.ts)
          );
          return;
        }
        // Ignore if already in this exact call
        if (activeCallRef.current?.callId === callId) return;

        setIncomingCall({
          callId,
          roomId: buildCallRoomId(callId),
          fromId: event.fromId,
          fromName: event.fromName,
          fromHandle: event.fromHandle,
          kind: event.kind,
          video: event.video,
          label: event.label,
          receivedAt: now,
        });
        return;
      }

      if (event.type === 'accept') {
        const active = activeCallRef.current;
        if (!active || active.callId !== callId) return;
        if (normalizeCallHandle(event.fromHandle) === myHandle) return;
        setActiveCall((prev) =>
          prev && prev.callId === callId
            ? {
                ...prev,
                status: 'connecting',
                startedAt: prev.startedAt ?? Date.now(),
              }
            : prev
        );
        // Kick off WebRTC peer offer toward acceptor
        const peer = ensurePeerConnection(event.fromHandle);
        if (peer && !isPolitePeer(myHandle, event.fromHandle)) {
          try {
            peer.makingOffer = true;
            await peer.pc.setLocalDescription();
            if (peer.pc.localDescription?.type === 'offer') {
              dispatchSignal(
                {
                  type: 'offer',
                  eventId: makeCallEventId('off'),
                  callId,
                  fromHandle: currentUserRef.current.handle,
                  toHandle: event.fromHandle,
                  sdp: { type: 'offer', sdp: peer.pc.localDescription.sdp || '' },
                  ts: Date.now(),
                },
                { roomId: active.roomId }
              );
            }
          } catch {
            // ignore
          } finally {
            peer.makingOffer = false;
          }
        }
        return;
      }

      if (event.type === 'decline') {
        if (incomingCallRef.current?.callId === callId) {
          setIncomingCall(null);
        }
        const active = activeCallRef.current;
        if (active && active.callId === callId && active.kind === 'dm') {
          if (normalizeCallHandle(event.fromHandle) === myHandle) return;
          playCallLeaveSound();
          onToast(
            event.reason === 'busy'
              ? `@${event.fromHandle} is in another call.`
              : event.reason === 'missed'
              ? `@${event.fromHandle} didn't answer.`
              : `@${event.fromHandle} declined the call.`
          );
          closeAllPeers();
          stopLocalMedia();
          setActiveCall(null);
          setExpandedStageOpen(false);
        }
        return;
      }

      if (event.type === 'join' || event.type === 'state') {
        const senderKey = normalizeCallHandle(event.participant?.handle);
        if (!senderKey) return;
        applyParticipantEvent(
          callId,
          event.kind,
          event.label,
          eventTs,
          source,
          event.participant
        );
        if (senderKey !== myHandle) {
          if (event.participant?.screenSharing === false) {
            delete remoteStreamScreenIdsRef.current[senderKey];
            setRemoteScreenStreamsByHandle((prev) => {
              if (!(senderKey in prev)) return prev;
              const next = { ...prev };
              delete next[senderKey];
              return next;
            });
          } else if (
            event.participant?.screenSharing &&
            event.participant.screenStreamId
          ) {
            const scrId = event.participant.screenStreamId;
            if (!remoteStreamScreenIdsRef.current[senderKey]) {
              remoteStreamScreenIdsRef.current[senderKey] = new Set();
            }
            remoteStreamScreenIdsRef.current[senderKey].add(scrId);
            const maybeMisplaced = remoteStreamsRef.current[senderKey];
            if (maybeMisplaced && maybeMisplaced.id === scrId) {
              setRemoteScreenStreamsByHandle((prev) => ({
                ...prev,
                [senderKey]: maybeMisplaced,
              }));
              setRemoteStreamsByHandle((prev) => {
                if (!(senderKey in prev)) return prev;
                const next = { ...prev };
                delete next[senderKey];
                return next;
              });
            }
          }
        }
        const active = activeCallRef.current;
        if (active && active.callId === callId && senderKey !== myHandle && source === 'remote') {
          if (event.type === 'join') {
            playCallJoinSound();
          }
          setActiveCall((prev) =>
            prev && prev.callId === callId && prev.status !== 'connected'
              ? {
                  ...prev,
                  status: 'connected',
                  startedAt: prev.startedAt ?? Date.now(),
                }
              : prev
          );
          ensurePeerConnection(senderKey);
        }
        return;
      }

      if (event.type === 'leave') {
        const senderKey = normalizeCallHandle(event.fromHandle);
        if (!senderKey) return;
        applyParticipantEvent(callId, 'voice', '', eventTs, source, undefined, senderKey);
        if (incomingCallRef.current?.callId === callId && senderKey !== myHandle) {
          setIncomingCall(null);
        }
        const active = activeCallRef.current;
        if (active && active.callId === callId && senderKey !== myHandle) {
          closePeer(senderKey);
          if (source === 'remote') {
            playCallLeaveSound();
          }
          if (active.kind === 'dm') {
            onToast(`@${event.fromHandle} left the call.`);
            closeAllPeers();
            stopLocalMedia();
            setActiveCall(null);
            setExpandedStageOpen(false);
          }
        }
        return;
      }

      // SDP / ICE WebRTC signaling — only process when actively in this call and targeted to us
      const active = activeCallRef.current;
      if (!active || active.callId !== callId) return;
      if (source === 'history') return;
      if (normalizeCallHandle(event.fromHandle) === myHandle) return;
      if (normalizeCallHandle(event.toHandle) !== myHandle) return;

      const peer = ensurePeerConnection(event.fromHandle);
      if (!peer) return;
      const pc = peer.pc;

      if (event.type === 'offer') {
        try {
          const polite = isPolitePeer(myHandle, event.fromHandle);
          const offerCollision = peer.makingOffer || pc.signalingState !== 'stable';
          peer.ignoreOffer = !polite && offerCollision;
          if (peer.ignoreOffer) return;

          await pc.setRemoteDescription(new RTCSessionDescription(event.sdp));
          for (const queued of peer.pendingIce.splice(0)) {
            await pc.addIceCandidate(new RTCIceCandidate(queued)).catch(() => {});
          }
          await pc.setLocalDescription();
          if (pc.localDescription?.type === 'answer') {
            dispatchSignal(
              {
                type: 'answer',
                eventId: makeCallEventId('ans'),
                callId,
                fromHandle: currentUserRef.current.handle,
                toHandle: event.fromHandle,
                sdp: { type: 'answer', sdp: pc.localDescription.sdp || '' },
                ts: Date.now(),
              },
              { roomId: active.roomId }
            );
          }
        } catch {
          // Ignore transient SDP errors
        }
        return;
      }

      if (event.type === 'answer') {
        try {
          if (pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(event.sdp));
            for (const queued of peer.pendingIce.splice(0)) {
              await pc.addIceCandidate(new RTCIceCandidate(queued)).catch(() => {});
            }
          }
        } catch {
          // Ignore duplicate/stale answer
        }
        return;
      }

      if (event.type === 'ice') {
        try {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            await pc.addIceCandidate(new RTCIceCandidate(event.candidate)).catch(() => {});
          } else {
            peer.pendingIce.push(event.candidate);
          }
        } catch {
          // Ignore bad ICE candidate
        }
      }
    },
    [
      applyParticipantEvent,
      closeAllPeers,
      closePeer,
      dispatchSignal,
      ensurePeerConnection,
      markEventSeen,
      onToast,
      stopLocalMedia,
    ]
  );

  // Allow App.tsx's main WebSocket handler to feed any call room message straight in
  const ingestBackendCallMessage = useCallback(
    (msg: BackendChatMessage): boolean => {
      const room = msg.room || '';
      if (
        room !== CALL_LOBBY_ROOM &&
        !room.startsWith('call:') &&
        !room.startsWith('call-inbox:')
      ) {
        return false;
      }
      const decoded = decodeCallSignal(msg.body);
      if (decoded) {
        void handleIncomingSignal(decoded, 'remote', msg.time);
      }
      return true;
    },
    [handleIncomingSignal]
  );

  const leaveCall = useCallback(
    (silent = false, options?: { skipLog?: boolean }) => {
      const active = activeCallRef.current;
      if (!active) return;
      const myHandle = currentUserRef.current.handle;
      const now = Date.now();
      if (active.kind === 'dm' && active.partnerHandle && !options?.skipLog) {
        const meta = dmCallMetaRef.current;
        if (active.status === 'calling') {
          emitCallLogOnce(
            {
              callId: active.callId,
              outcome: 'cancelled',
              video: meta?.callId === active.callId ? meta.video : active.videoEnabled,
              callerHandle: myHandle,
              callerName: currentUserRef.current.name,
              calleeHandle: active.partnerHandle,
              calleeName: active.partnerName || active.label,
              ts: now,
            },
            active.partnerHandle,
            String(meta?.attemptId || now)
          );
        } else if (active.startedAt) {
          const durationSec = Math.max(1, Math.floor((now - active.startedAt) / 1000));
          emitCallLogOnce(
            {
              callId: active.callId,
              outcome: 'ended',
              video: meta?.callId === active.callId ? meta.video : active.videoEnabled,
              callerHandle: meta?.callId === active.callId ? meta.callerHandle : myHandle,
              callerName:
                meta?.callId === active.callId ? meta.callerName : currentUserRef.current.name,
              calleeHandle:
                meta?.callId === active.callId ? meta.calleeHandle : active.partnerHandle,
              calleeName:
                meta?.callId === active.callId
                  ? meta.calleeName
                  : active.partnerName || active.label,
              durationSec,
              ts: now,
            },
            active.partnerHandle,
            String(meta?.attemptId || active.startedAt)
          );
        }
      }
      dmCallMetaRef.current = null;
      dispatchSignal(
        {
          type: 'leave',
          eventId: makeCallEventId('lv'),
          callId: active.callId,
          fromHandle: myHandle,
          ts: now,
        },
        {
          roomId: active.roomId,
          alsoToLobby: active.kind === 'voice',
          toInboxHandle: active.kind === 'dm' ? active.partnerHandle : undefined,
        }
      );
      applyParticipantEvent(active.callId, active.kind, active.label, now, 'local', undefined, myHandle);
      closeAllPeers();
      stopLocalMedia();
      setActiveCall(null);
      setCallDurationSec(0);
      setExpandedStageOpen(false);
      if (!silent) {
        playCallLeaveSound();
      }
    },
    [applyParticipantEvent, closeAllPeers, dispatchSignal, emitCallLogOnce, stopLocalMedia]
  );

  const broadcastLocalState = useCallback(
    (nextCall: ActiveCallState) => {
      const now = Date.now();
      const meParticipant = buildLocalParticipant(nextCall);
      applyParticipantEvent(
        nextCall.callId,
        nextCall.kind,
        nextCall.label,
        now,
        'local',
        meParticipant
      );
      dispatchSignal(
        {
          type: 'state',
          eventId: makeCallEventId('st'),
          callId: nextCall.callId,
          kind: nextCall.kind,
          label: nextCall.label,
          participant: meParticipant,
          ts: now,
        },
        { roomId: nextCall.roomId, alsoToLobby: nextCall.kind === 'voice' }
      );
      lastSignaledAtRef.current = now;
    },
    [applyParticipantEvent, buildLocalParticipant, dispatchSignal]
  );

  // Non-blocking capture after instant muted join (Discord-in-browser behavior):
  // user enters the call immediately muted, and only unmutes if/when permission is granted.
  const attachJoinMediaInBackground = useCallback(
    async (
      callId: string,
      withVideo: boolean,
      micState: 'granted' | 'denied' | 'prompt' | 'unknown'
    ) => {
      if (micState === 'denied') return;
      const { stream, notice } = await acquireUserMedia(withVideo);
      const current = activeCallRef.current;
      if (!current || current.callId !== callId) {
        stream?.getTracks().forEach((t) => t.stop());
        return;
      }

      if (stream && stream.getAudioTracks().length > 0) {
        const keepMuted = Boolean(current.deafened);
        stream.getAudioTracks().forEach((t) => {
          t.enabled = !keepMuted;
        });
        const merged = localStreamRef.current ?? new MediaStream();
        for (const track of stream.getTracks()) {
          if (!merged.getTracks().some((t) => t.id === track.id)) {
            merged.addTrack(track);
          }
        }
        localStreamRef.current = merged;
        setLocalStream(new MediaStream(merged.getTracks()));
        startAnalyzerForStream(normalizeCallHandle(currentUserRef.current.handle), merged);

        for (const entry of Object.values(peersRef.current)) {
          for (const track of stream.getTracks()) {
            try {
              if (track.kind === 'audio') {
                const recvTx = entry.pc
                  .getTransceivers()
                  .find((t) => t.receiver?.track?.kind === 'audio' && !t.sender?.track);
                if (recvTx) {
                  recvTx.direction = 'sendrecv';
                  await recvTx.sender.replaceTrack(track);
                  continue;
                }
              }
              if (!entry.pc.getSenders().some((s) => s.track?.id === track.id)) {
                entry.pc.addTrack(track, merged);
              }
            } catch {
              // ignore transient negotiation errors
            }
          }
        }

        const latest = activeCallRef.current;
        if (!latest || latest.callId !== callId) return;
        const stillDeafened = Boolean(latest.deafened);
        const updated: ActiveCallState = {
          ...latest,
          muted: stillDeafened,
          videoEnabled: Boolean(stream.getVideoTracks().length && withVideo),
          mediaNotice: notice ?? null,
        };
        activeCallRef.current = updated;
        setActiveCall(updated);
        broadcastLocalState(updated);
        if (!stillDeafened) {
          playCallUnmuteSound();
        }
      } else if (notice) {
        setActiveCall((prev) =>
          prev && prev.callId === callId ? { ...prev, mediaNotice: notice } : prev
        );
      }
    },
    [acquireUserMedia, broadcastLocalState, startAnalyzerForStream]
  );

  const startDmCall = useCallback(
    async (partner: MakerProfile, options?: { video?: boolean; dmThreadId?: string }) => {
      const withVideo = Boolean(options?.video);
      const myHandle = currentUserRef.current.handle;
      if (!partner || normalizeCallHandle(partner.handle) === normalizeCallHandle(myHandle)) {
        return;
      }
      if (activeCallRef.current) {
        const existing = activeCallRef.current;
        if (
          existing.kind === 'dm' &&
          normalizeCallHandle(existing.partnerHandle) === normalizeCallHandle(partner.handle)
        ) {
          onNavigateToCall?.(existing);
          return;
        }
        leaveCall(true);
      }

      const callId = buildDmCallId(myHandle, partner.handle);
      const roomId = buildCallRoomId(callId);
      const micState = await queryMediaPermissionState('microphone');
      const initialNotice =
        micState === 'granted'
          ? null
          : micState === 'denied'
          ? describeMediaError(null, 'audio', { frameBlocked: isFeaturePolicyBlocked('microphone') })
          : 'Joined muted — tap Mic to allow microphone access.';

      const nextCall: ActiveCallState = {
        callId,
        roomId,
        kind: 'dm',
        label: partner.name,
        partnerHandle: partner.handle,
        partnerName: partner.name,
        dmThreadId: options?.dmThreadId,
        status: 'calling',
        startedAt: null,
        muted: true,
        deafened: false,
        videoEnabled: false,
        screenSharing: false,
        minimized: false,
        mediaNotice: initialNotice,
      };

      const now = Date.now();
      dmCallMetaRef.current = {
        callId,
        callerHandle: currentUserRef.current.handle,
        callerName: currentUserRef.current.name,
        calleeHandle: partner.handle,
        calleeName: partner.name,
        video: withVideo,
        attemptId: now,
      };
      activeCallRef.current = nextCall;
      setActiveCall(nextCall);
      setIncomingCall(null);
      setCallDurationSec(0);
      playCallJoinSound();

      const meParticipant = buildLocalParticipant(nextCall);
      applyParticipantEvent(callId, 'dm', partner.name, now, 'local', meParticipant);
      dispatchSignal(
        {
          type: 'join',
          eventId: makeCallEventId('jn'),
          callId,
          kind: 'dm',
          label: partner.name,
          participant: meParticipant,
          ts: now,
        },
        { roomId }
      );
      dispatchSignal(
        {
          type: 'invite',
          eventId: makeCallEventId('inv'),
          callId,
          fromHandle: currentUserRef.current.handle,
          fromName: currentUserRef.current.name,
          fromId: currentUserRef.current.id,
          toHandle: partner.handle,
          kind: 'dm',
          video: withVideo,
          label: currentUserRef.current.name,
          ts: now,
        },
        { roomId, toInboxHandle: partner.handle }
      );
      onNavigateToCall?.(nextCall);
      void attachJoinMediaInBackground(callId, withVideo, micState);
    },
    [
      applyParticipantEvent,
      attachJoinMediaInBackground,
      buildLocalParticipant,
      dispatchSignal,
      isFeaturePolicyBlocked,
      leaveCall,
      onNavigateToCall,
      queryMediaPermissionState,
    ]
  );

  const joinVoiceChannel = useCallback(
    async (channelId: string, options?: { video?: boolean }) => {
      const def = VOICE_CHANNELS.find((vc) => vc.id === channelId);
      if (!def) return;
      if (activeCallRef.current?.callId === def.id) {
        onNavigateToCall?.(activeCallRef.current);
        return;
      }
      if (activeCallRef.current) {
        leaveCall(true);
      }

      const withVideo = Boolean(options?.video);
      const micState = await queryMediaPermissionState('microphone');
      const initialNotice =
        micState === 'granted'
          ? null
          : micState === 'denied'
          ? describeMediaError(null, 'audio', { frameBlocked: isFeaturePolicyBlocked('microphone') })
          : 'Joined muted — tap Mic to allow microphone access.';

      const now = Date.now();
      const nextCall: ActiveCallState = {
        callId: def.id,
        roomId: buildCallRoomId(def.id),
        kind: 'voice',
        label: def.name,
        voiceChannelId: def.id,
        status: 'connected',
        startedAt: now,
        muted: true,
        deafened: false,
        videoEnabled: false,
        screenSharing: false,
        minimized: false,
        mediaNotice: initialNotice,
      };

      activeCallRef.current = nextCall;
      setActiveCall(nextCall);
      setIncomingCall(null);
      setCallDurationSec(0);
      playCallJoinSound();

      const meParticipant = buildLocalParticipant(nextCall);
      applyParticipantEvent(def.id, 'voice', def.name, now, 'local', meParticipant);
      dispatchSignal(
        {
          type: 'join',
          eventId: makeCallEventId('jn'),
          callId: def.id,
          kind: 'voice',
          label: def.name,
          participant: meParticipant,
          ts: now,
        },
        { roomId: nextCall.roomId, alsoToLobby: true }
      );
      const existingMembers = pruneStaleCallParticipants(
        participantsByCallIdRef.current[def.id] || [],
        now,
        CALL_PARTICIPANT_TTL_MS
      );
      const myKey = normalizeCallHandle(currentUserRef.current.handle);
      for (const member of existingMembers) {
        const mk = normalizeCallHandle(member.handle);
        if (mk && mk !== myKey) {
          ensurePeerConnection(mk);
        }
      }
      onNavigateToCall?.(nextCall);
      void attachJoinMediaInBackground(def.id, withVideo, micState);
    },
    [
      applyParticipantEvent,
      attachJoinMediaInBackground,
      buildLocalParticipant,
      dispatchSignal,
      ensurePeerConnection,
      isFeaturePolicyBlocked,
      leaveCall,
      onNavigateToCall,
      queryMediaPermissionState,
    ]
  );

  const acceptIncomingCall = useCallback(
    async (withVideoOverride?: boolean) => {
      const inc = incomingCallRef.current;
      if (!inc) return;
      if (activeCallRef.current) {
        leaveCall(true);
      }

      const wantVideo = withVideoOverride !== undefined ? withVideoOverride : inc.video;
      const micState = await queryMediaPermissionState('microphone');
      const initialNotice =
        micState === 'granted'
          ? null
          : micState === 'denied'
          ? describeMediaError(null, 'audio', { frameBlocked: isFeaturePolicyBlocked('microphone') })
          : 'Joined muted — tap Mic to allow microphone access.';

      const now = Date.now();
      const nextCall: ActiveCallState = {
        callId: inc.callId,
        roomId: inc.roomId,
        kind: inc.kind,
        label: inc.fromName,
        partnerHandle: inc.fromHandle,
        partnerName: inc.fromName,
        status: 'connected',
        startedAt: now,
        muted: true,
        deafened: false,
        videoEnabled: false,
        screenSharing: false,
        minimized: false,
        mediaNotice: initialNotice,
      };

      dmCallMetaRef.current = {
        callId: inc.callId,
        callerHandle: inc.fromHandle,
        callerName: inc.fromName,
        calleeHandle: currentUserRef.current.handle,
        calleeName: currentUserRef.current.name,
        video: Boolean(inc.video || wantVideo),
        attemptId: inc.receivedAt || now,
      };
      activeCallRef.current = nextCall;
      setIncomingCall(null);
      setActiveCall(nextCall);
      setCallDurationSec(0);
      playCallJoinSound();

      const meParticipant = buildLocalParticipant(nextCall);
      applyParticipantEvent(inc.callId, inc.kind, inc.fromName, now, 'local', meParticipant);
      dispatchSignal(
        {
          type: 'accept',
          eventId: makeCallEventId('acc'),
          callId: inc.callId,
          fromHandle: currentUserRef.current.handle,
          fromName: currentUserRef.current.name,
          ts: now,
        },
        { roomId: inc.roomId, toInboxHandle: inc.fromHandle }
      );
      dispatchSignal(
        {
          type: 'join',
          eventId: makeCallEventId('jn'),
          callId: inc.callId,
          kind: inc.kind,
          label: inc.fromName,
          participant: meParticipant,
          ts: now,
        },
        { roomId: inc.roomId }
      );
      ensurePeerConnection(inc.fromHandle);
      onNavigateToCall?.(nextCall);
      void attachJoinMediaInBackground(inc.callId, wantVideo, micState);
    },
    [
      applyParticipantEvent,
      attachJoinMediaInBackground,
      buildLocalParticipant,
      dispatchSignal,
      ensurePeerConnection,
      isFeaturePolicyBlocked,
      leaveCall,
      onNavigateToCall,
      queryMediaPermissionState,
    ]
  );

  const declineIncomingCall = useCallback(() => {
    const inc = incomingCallRef.current;
    if (!inc) return;
    const now = Date.now();
    setIncomingCall(null);
    playCallLeaveSound();
    dispatchSignal(
      {
        type: 'decline',
        eventId: makeCallEventId('dec'),
        callId: inc.callId,
        fromHandle: currentUserRef.current.handle,
        reason: 'declined',
        ts: now,
      },
      { roomId: inc.roomId, toInboxHandle: inc.fromHandle }
    );
    emitCallLogOnce(
      {
        callId: inc.callId,
        outcome: 'declined',
        video: inc.video,
        callerHandle: inc.fromHandle,
        callerName: inc.fromName,
        calleeHandle: currentUserRef.current.handle,
        calleeName: currentUserRef.current.name,
        ts: now,
      },
      inc.fromHandle,
      String(inc.receivedAt || now)
    );
  }, [dispatchSignal, emitCallLogOnce]);

  const toggleMute = useCallback(async () => {
    const active = activeCallRef.current;
    if (!active) return;
    const nextMuted = !active.muted;
    const nextDeafened = nextMuted ? active.deafened : false;
    let stream = localStreamRef.current;
    let retryNotice: string | null = null;

    // If unmuting from listen-only mode (no mic track yet), retry microphone capture cleanly
    if (!nextMuted && (!stream || stream.getAudioTracks().length === 0)) {
      const { stream: micStream, notice } = await acquireUserMedia(false);
      retryNotice = notice;
      if (micStream && micStream.getAudioTracks().length > 0) {
        const audioTrack = micStream.getAudioTracks()[0];
        const merged = stream ?? new MediaStream();
        merged.addTrack(audioTrack);
        localStreamRef.current = merged;
        stream = merged;
        setLocalStream(new MediaStream(merged.getTracks()));
        startAnalyzerForStream(normalizeCallHandle(currentUserRef.current.handle), merged);
        for (const entry of Object.values(peersRef.current)) {
          try {
            const recvSender = entry.pc
              .getTransceivers()
              .find((t) => t.receiver?.track?.kind === 'audio' && !t.sender?.track);
            if (recvSender) {
              recvSender.direction = 'sendrecv';
              await recvSender.sender.replaceTrack(audioTrack);
            } else {
              entry.pc.addTrack(audioTrack, merged);
            }
          } catch {
            // ignore
          }
        }
      } else if (notice) {
        onToast(notice);
        setActiveCall((prev) => (prev ? { ...prev, mediaNotice: notice } : prev));
        return;
      }
    }

    if (stream) {
      stream.getAudioTracks().forEach((t) => {
        t.enabled = !(nextMuted || nextDeafened);
      });
    }
    const hasAudio = Boolean(stream && stream.getAudioTracks().length > 0);
    const updated: ActiveCallState = {
      ...active,
      muted: nextMuted,
      deafened: nextDeafened,
      ...(hasAudio ? { mediaNotice: null } : retryNotice ? { mediaNotice: retryNotice } : {}),
    };
    if (nextMuted) playCallMuteSound();
    else playCallUnmuteSound();
    setActiveCall(updated);
    broadcastLocalState(updated);
  }, [acquireUserMedia, broadcastLocalState, onToast, startAnalyzerForStream]);

  const toggleDeafen = useCallback(() => {
    const active = activeCallRef.current;
    if (!active) return;
    const nextDeafened = !active.deafened;
    let nextMuted: boolean;
    if (nextDeafened) {
      mutedBeforeDeafenRef.current = active.muted;
      nextMuted = true;
    } else {
      nextMuted = mutedBeforeDeafenRef.current;
    }
    const updated: ActiveCallState = {
      ...active,
      deafened: nextDeafened,
      muted: nextMuted,
    };
    const stream = localStreamRef.current;
    if (stream) {
      stream.getAudioTracks().forEach((t) => {
        t.enabled = !(nextMuted || nextDeafened);
      });
    }
    if (nextDeafened) playCallDeafenSound();
    else playCallUndeafenSound();
    setActiveCall(updated);
    broadcastLocalState(updated);
  }, [broadcastLocalState]);

  const toggleCamera = useCallback(async () => {
    const active = activeCallRef.current;
    if (!active) return;

    if (active.videoEnabled) {
      const stream = localStreamRef.current;
      if (stream) {
        for (const track of stream.getVideoTracks()) {
          track.stop();
          stream.removeTrack(track);
          for (const entry of Object.values(peersRef.current)) {
            const sender = entry.pc.getSenders().find((s) => s.track?.id === track.id);
            if (sender) {
              try {
                entry.pc.removeTrack(sender);
              } catch {
                // ignore
              }
            }
          }
        }
        setLocalStream(stream.getTracks().length > 0 ? new MediaStream(stream.getTracks()) : null);
      }
      const updated = { ...active, videoEnabled: false };
      setActiveCall(updated);
      broadcastLocalState(updated);
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      const notice = describeMediaError(null, 'video', {
        frameBlocked: isFeaturePolicyBlocked('camera'),
      });
      setActiveCall((prev) => (prev ? { ...prev, mediaNotice: notice } : prev));
      onToast(notice);
      return;
    }

    try {
      let camStream: MediaStream;
      try {
        camStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        });
      } catch (constraintErr) {
        const cName =
          constraintErr && typeof constraintErr === 'object'
            ? (constraintErr as { name?: string }).name
            : '';
        if (cName === 'OverconstrainedError' || cName === 'ConstraintNotSatisfiedError') {
          camStream = await navigator.mediaDevices.getUserMedia({ video: true });
        } else {
          throw constraintErr;
        }
      }
      const videoTrack = camStream.getVideoTracks()[0];
      if (!videoTrack) return;

      const existing = localStreamRef.current ?? new MediaStream();
      existing.addTrack(videoTrack);
      localStreamRef.current = existing;
      setLocalStream(new MediaStream(existing.getTracks()));

      for (const entry of Object.values(peersRef.current)) {
        try {
          const inactiveVideoTx = entry.pc
            .getTransceivers()
            .find(
              (t) =>
                t.receiver?.track?.kind === 'video' &&
                !t.sender?.track &&
                !screenSendersRef.current.has(t.sender)
            );
          if (inactiveVideoTx) {
            inactiveVideoTx.direction = 'sendrecv';
            await inactiveVideoTx.sender.replaceTrack(videoTrack);
          } else {
            entry.pc.addTrack(videoTrack, existing);
          }
        } catch {
          // ignore
        }
      }
      const updated = { ...active, videoEnabled: true, mediaNotice: null };
      setActiveCall(updated);
      broadcastLocalState(updated);
    } catch (err) {
      const errName = err && typeof err === 'object' ? (err as { name?: string }).name : 'Error';
      const errMsg = err && typeof err === 'object' ? (err as { message?: string }).message : '';
      console.warn('[call] camera getUserMedia failed:', errName, errMsg);
      const notice = describeMediaError(err, 'video', {
        frameBlocked: isFeaturePolicyBlocked('camera'),
      });
      setActiveCall((prev) => (prev ? { ...prev, mediaNotice: notice } : prev));
      onToast(notice);
    }
  }, [broadcastLocalState, isFeaturePolicyBlocked, onToast]);

  const stopScreenShare = useCallback(() => {
    const scr = screenStreamRef.current;
    if (scr) {
      for (const track of scr.getTracks()) {
        track.onended = null;
        track.stop();
        for (const entry of Object.values(peersRef.current)) {
          const sender = entry.pc.getSenders().find((s) => s.track?.id === track.id);
          if (sender) {
            try {
              entry.pc.removeTrack(sender);
            } catch {
              // ignore
            }
          }
        }
      }
      screenStreamRef.current = null;
      setScreenStream(null);
    }
    const active = activeCallRef.current;
    if (active && active.screenSharing) {
      const updated = { ...active, screenSharing: false };
      activeCallRef.current = updated;
      setActiveCall(updated);
      broadcastLocalState(updated);
    }
  }, [broadcastLocalState]);

  const toggleScreenShare = useCallback(async () => {
    const active = activeCallRef.current;
    if (!active) return;
    if (active.screenSharing) {
      stopScreenShare();
      playCallMuteSound();
      return;
    }

    const inIframe = typeof window !== 'undefined' && window.self !== window.top;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
      const notice = describeMediaError(null, 'screen', {
        frameBlocked: inIframe || isFeaturePolicyBlocked('display-capture'),
      });
      setActiveCall((prev) => (prev ? { ...prev, mediaNotice: notice } : prev));
      onToast(notice);
      return;
    }

    try {
      let scr: MediaStream;
      try {
        scr = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 30, max: 60 } },
          audio: true,
        });
      } catch (constraintErr) {
        const cName =
          constraintErr && typeof constraintErr === 'object'
            ? (constraintErr as { name?: string }).name
            : '';
        if (
          cName === 'TypeError' ||
          cName === 'OverconstrainedError' ||
          cName === 'ConstraintNotSatisfiedError'
        ) {
          scr = await navigator.mediaDevices.getDisplayMedia({ video: true });
        } else {
          throw constraintErr;
        }
      }

      // If user left the call while choosing a screen, clean up immediately
      if (!activeCallRef.current || activeCallRef.current.callId !== active.callId) {
        scr.getTracks().forEach((t) => t.stop());
        return;
      }

      const prevScr = screenStreamRef.current;
      if (prevScr) {
        prevScr.getTracks().forEach((t) => {
          t.onended = null;
          t.stop();
        });
      }

      const videoTrack = scr.getVideoTracks()[0];
      if (!videoTrack) {
        scr.getTracks().forEach((t) => t.stop());
        const notice = describeMediaError(null, 'screen', {});
        setActiveCall((prev) => (prev ? { ...prev, mediaNotice: notice } : prev));
        onToast(notice);
        return;
      }
      if ('contentHint' in videoTrack) {
        try {
          videoTrack.contentHint = 'detail';
        } catch {
          // ignore
        }
      }
      videoTrack.onended = () => {
        stopScreenShare();
      };

      screenStreamRef.current = scr;
      setScreenStream(scr);

      for (const entry of Object.values(peersRef.current)) {
        for (const track of scr.getTracks()) {
          try {
            const sender = entry.pc.addTrack(track, scr);
            screenSendersRef.current.add(sender);
          } catch {
            // ignore
          }
        }
      }

      const latestActive = activeCallRef.current;
      const updated = { ...latestActive, screenSharing: true, mediaNotice: null };
      activeCallRef.current = updated;
      setActiveCall(updated);
      broadcastLocalState(updated);
      playCallUnmuteSound();
    } catch (err) {
      const errObj =
        err && typeof err === 'object' ? (err as { name?: string; message?: string }) : null;
      const errName = (errObj?.name || '').trim();
      const errMsg = (errObj?.message || '').toLowerCase();
      const policyBlocked =
        isFeaturePolicyBlocked('display-capture') ||
        errMsg.includes('permissions policy') ||
        errMsg.includes('feature policy') ||
        errMsg.includes('disallowed by') ||
        (inIframe && errName === 'NotAllowedError');

      if (!policyBlocked && (errName === 'AbortError' || errMsg.includes('cancel'))) {
        onToast('Screen share cancelled.');
        return;
      }

      console.warn('[call] getDisplayMedia failed:', errName, errObj?.message || '');
      const notice = describeMediaError(err, 'screen', { frameBlocked: policyBlocked });
      setActiveCall((prev) => (prev ? { ...prev, mediaNotice: notice } : prev));
      onToast(notice);
    }
  }, [broadcastLocalState, isFeaturePolicyBlocked, onToast, stopScreenShare]);

  const toggleMinimized = useCallback(() => {
    setActiveCall((prev) => (prev ? { ...prev, minimized: !prev.minimized } : prev));
  }, []);

  // BroadcastChannel for instant multi-tab calls (works in demo & live)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
    const bc = new BroadcastChannel(CALL_BROADCAST_CHANNEL);
    bcRef.current = bc;
    bc.onmessage = (ev: MessageEvent<CallSignalEvent>) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      void handleIncomingSignal(ev.data, 'remote');
    };
    return () => {
      bc.close();
      bcRef.current = null;
    };
  }, [handleIncomingSignal]);

  // Dedicated personal call-inbox WebSocket + polling fallback when signed in
  useEffect(() => {
    const token = getAuthToken();
    if (!liveUser || !token) return;
    const inboxRoom = buildCallInboxRoomId(liveUser.username);
    let closed = false;
    let ws: WebSocket | null = null;
    try {
      ws = createChatWebSocket(inboxRoom, token);
      inboxWsRef.current = ws;
      ws.addEventListener('message', (ev) => {
        if (closed) return;
        try {
          const payload = JSON.parse(String(ev.data)) as { type?: string; message?: BackendChatMessage };
          if (payload.type === 'message' && payload.message?.body) {
            const decoded = decodeCallSignal(payload.message.body);
            if (decoded) {
              void handleIncomingSignal(decoded, 'remote', payload.message.time);
            }
          }
        } catch {
          // ignore
        }
      });
    } catch {
      // ignore WS failure; polling covers it
    }

    const pollInbox = async () => {
      if (closed || document.hidden) return;
      const msgs = await fetchRoomMessages(inboxRoom, 20).catch(() => null);
      if (closed || !msgs) return;
      for (const m of msgs) {
        const decoded = decodeCallSignal(m.body);
        if (decoded) {
          void handleIncomingSignal(decoded, 'remote', m.time);
        }
      }
    };
    const timer = window.setInterval(() => {
      void pollInbox();
    }, INBOX_POLL_MS);

    return () => {
      closed = true;
      window.clearInterval(timer);
      try {
        ws?.close();
      } catch {
        // ignore
      }
      if (inboxWsRef.current === ws) {
        inboxWsRef.current = null;
      }
    };
  }, [liveUser, handleIncomingSignal]);

  // Dedicated WebSocket + fast polling for active call room signaling
  useEffect(() => {
    const call = activeCall;
    const token = getAuthToken();
    if (!call || !liveUser || !token) return;

    let closed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    const connectWs = () => {
      if (closed) return;
      try {
        const socket = createChatWebSocket(call.roomId, token);
        ws = socket;
        callWsRef.current = socket;
        callWsRoomRef.current = call.roomId;
        socket.addEventListener('message', (ev) => {
          if (closed) return;
          try {
            const payload = JSON.parse(String(ev.data)) as { type?: string; message?: BackendChatMessage };
            if (payload.type === 'message' && payload.message?.body) {
              const decoded = decodeCallSignal(payload.message.body);
              if (decoded) {
                void handleIncomingSignal(decoded, 'remote', payload.message.time);
              }
            }
          } catch {
            // ignore
          }
        });
        socket.addEventListener('close', () => {
          if (callWsRef.current === socket) {
            callWsRef.current = null;
            callWsRoomRef.current = null;
          }
          if (!closed) {
            reconnectTimer = window.setTimeout(connectWs, 3000);
          }
        });
      } catch {
        // ignore
      }
    };
    connectWs();

    const pollCallRoom = async () => {
      if (closed) return;
      const msgs = await fetchRoomMessages(call.roomId, 50).catch(() => null);
      if (closed || !msgs) return;
      for (const m of msgs) {
        const decoded = decodeCallSignal(m.body);
        if (decoded) {
          void handleIncomingSignal(decoded, 'remote', m.time);
        }
      }
    };
    void pollCallRoom();
    const timer = window.setInterval(() => {
      void pollCallRoom();
    }, ACTIVE_ROOM_POLL_MS);

    return () => {
      closed = true;
      window.clearInterval(timer);
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      try {
        ws?.close();
      } catch {
        // ignore
      }
      if (callWsRef.current === ws) {
        callWsRef.current = null;
        callWsRoomRef.current = null;
      }
    };
  }, [activeCall?.callId, activeCall?.roomId, liveUser, handleIncomingSignal]);

  // Poll call-lobby so Voice Channels & online rail show live call participants everywhere
  useEffect(() => {
    let cancelled = false;
    const pollLobby = async () => {
      const now = Date.now();
      setParticipantsByCallId((prev) => {
        let changed = false;
        const next: Record<string, CallParticipant[]> = {};
        for (const [k, list] of Object.entries(prev)) {
          const fresh = pruneStaleCallParticipants(list, now, CALL_PARTICIPANT_TTL_MS);
          next[k] = fresh;
          if (fresh !== list) changed = true;
        }
        return changed ? next : prev;
      });
      if (cancelled || !liveUser || document.hidden) return;
      const msgs = await fetchRoomMessages(CALL_LOBBY_ROOM, 60).catch(() => null);
      if (cancelled || !msgs) return;
      for (const m of msgs) {
        const decoded = decodeCallSignal(m.body);
        if (
          decoded &&
          (decoded.type === 'join' || decoded.type === 'state' || decoded.type === 'leave')
        ) {
          void handleIncomingSignal(decoded, 'history', m.time);
        }
      }
    };
    void pollLobby();
    const timer = window.setInterval(() => {
      void pollLobby();
    }, LOBBY_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [liveUser, handleIncomingSignal]);

  // Heartbeat while in an active call so our presence never expires
  useEffect(() => {
    if (!activeCall) return;
    const timer = window.setInterval(() => {
      const curr = activeCallRef.current;
      if (!curr) return;
      broadcastLocalState(curr);
    }, HEARTBEAT_MS);

    const onPageHide = () => {
      leaveCall(true);
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [activeCall?.callId, broadcastLocalState, leaveCall]);

  // Live call duration timer
  useEffect(() => {
    if (!activeCall?.startedAt) {
      setCallDurationSec(0);
      return;
    }
    const tick = () => {
      const started = activeCallRef.current?.startedAt;
      if (started) {
        setCallDurationSec(Math.max(0, Math.floor((Date.now() - started) / 1000)));
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [activeCall?.startedAt]);

  // Outgoing ringback sound & missed-call timeout
  useEffect(() => {
    if (!activeCall || activeCall.status !== 'calling') return;
    playCallRingOutSound();
    const ringTimer = window.setInterval(() => {
      playCallRingOutSound();
    }, 2800);
    const missTimer = window.setTimeout(() => {
      const curr = activeCallRef.current;
      if (curr && curr.status === 'calling') {
        const now = Date.now();
        if (curr.kind === 'dm' && curr.partnerHandle) {
          const meta = dmCallMetaRef.current;
          emitCallLogOnce(
            {
              callId: curr.callId,
              outcome: 'missed',
              video: meta?.callId === curr.callId ? meta.video : curr.videoEnabled,
              callerHandle: currentUserRef.current.handle,
              callerName: currentUserRef.current.name,
              calleeHandle: curr.partnerHandle,
              calleeName: curr.partnerName || curr.label,
              ts: now,
            },
            curr.partnerHandle,
            String(meta?.attemptId || now)
          );
        }
        onToast(`No answer from ${curr.partnerName || curr.label}.`);
        leaveCall(false, { skipLog: true });
      }
    }, OUTGOING_RING_TIMEOUT_MS);
    return () => {
      window.clearInterval(ringTimer);
      window.clearTimeout(missTimer);
    };
  }, [activeCall?.callId, activeCall?.status, emitCallLogOnce, leaveCall, onToast]);

  // Incoming ringtone loop & auto-expire
  useEffect(() => {
    if (!incomingCall) return;
    playCallRingInSound();
    const ringTimer = window.setInterval(() => {
      playCallRingInSound();
    }, 2200);
    const expireTimer = window.setTimeout(() => {
      setIncomingCall((curr) => (curr?.callId === incomingCall.callId ? null : curr));
    }, CALL_INVITE_TTL_MS);
    return () => {
      window.clearInterval(ringTimer);
      window.clearTimeout(expireTimer);
    };
  }, [incomingCall?.callId]);

  // Voice Activity Detection loop (Discord green speaking ring!)
  useEffect(() => {
    if (!activeCall) {
      setSpeakingByHandle((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      return;
    }
    const timer = window.setInterval(() => {
      const entries = Object.entries(analyzersRef.current);
      if (entries.length === 0) return;
      const selfKey = normalizeCallHandle(currentUserRef.current.handle);
      const currCall = activeCallRef.current;
      setSpeakingByHandle((prev) => {
        let changed = false;
        const next: Record<string, boolean> = { ...prev };
        for (const [key, entry] of entries) {
          let isSpeaking = false;
          if (!(key === selfKey && (currCall?.muted || currCall?.deafened))) {
            try {
              entry.analyser.getByteTimeDomainData(entry.data);
              isSpeaking = computeAudioLevelRms(entry.data) > CALL_SPEAKING_RMS_THRESHOLD;
            } catch {
              isSpeaking = false;
            }
          }
          if (Boolean(prev[key]) !== isSpeaking) {
            next[key] = isSpeaking;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, SPEAKING_SAMPLE_MS);
    return () => window.clearInterval(timer);
  }, [activeCall?.callId]);

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      closeAllPeers();
      stopLocalMedia();
    };
  }, [closeAllPeers, stopLocalMedia]);

  return {
    activeCall,
    incomingCall,
    participantsByCallId,
    metaByCallId,
    localStream,
    screenStream,
    remoteStreamsByHandle,
    remoteScreenStreamsByHandle,
    speakingByHandle,
    callDurationSec,
    callVolume,
    expandedStageOpen,
    setCallVolume,
    setExpandedStageOpen,
    startDmCall,
    joinVoiceChannel,
    acceptIncomingCall,
    declineIncomingCall,
    leaveCall,
    toggleMute,
    toggleDeafen,
    toggleCamera,
    toggleScreenShare,
    toggleMinimized,
    ingestBackendCallMessage,
  };
}
