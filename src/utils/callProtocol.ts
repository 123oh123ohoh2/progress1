import type {
  CallKind,
  CallLogData,
  CallLogOutcome,
  CallMediaMeta,
  CallParticipant,
  CallSignalEvent,
  MakerProfile,
  VoiceChannelDef,
} from '../types/studio';

export const CALL_EVENT_PREFIX = '[[call:v1]]';
export const CALL_LOG_PREFIX = '[[call-log:v1]]';
export const CALL_LOBBY_ROOM = 'call-lobby';
export const CALL_PARTICIPANT_TTL_MS = 65_000;
export const CALL_INVITE_TTL_MS = 45_000;
export const CALL_SPEAKING_RMS_THRESHOLD = 0.032;

export const VOICE_CHANNELS: VoiceChannelDef[] = [
  {
    id: 'vc-lounge',
    slug: 'lounge',
    name: 'Lounge',
    topic: 'Drop in to hang out, chat, or co-work live',
  },
  {
    id: 'vc-build-room',
    slug: 'build-room',
    name: 'Build Room',
    topic: 'Co-work together in voice or video',
  },
  {
    id: 'vc-chill',
    slug: 'late-night-chill',
    name: 'Late Night Chill',
    topic: 'Low-pressure voice & vibes',
  },
];

function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
    { urls: 'stun:openrelay.metered.ca:80' },
  ];

  const env =
    typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ? (import.meta as unknown as { env: Record<string, string | undefined> }).env
      : undefined;

  const customUrls = env?.VITE_TURN_URLS?.split(',')
    .map((u) => u.trim())
    .filter(Boolean);
  if (customUrls && customUrls.length > 0 && env?.VITE_TURN_USERNAME && env?.VITE_TURN_CREDENTIAL) {
    servers.push({
      urls: customUrls,
      username: env.VITE_TURN_USERNAME,
      credential: env.VITE_TURN_CREDENTIAL,
    });
  } else {
    servers.push(
      {
        urls: [
          'turn:openrelay.metered.ca:80',
          'turn:openrelay.metered.ca:443',
          'turn:openrelay.metered.ca:443?transport=tcp',
          'turns:openrelay.metered.ca:443?transport=tcp',
        ],
        username: 'openrelayproject',
        credential: 'openrelayproject',
      }
    );
  }

  return servers;
}

export const RTC_CONFIGURATION: RTCConfiguration = {
  iceServers: buildIceServers(),
  iceCandidatePoolSize: 6,
  iceTransportPolicy: 'all',
};

export function normalizeCallHandle(raw?: string | null): string {
  return (raw || '').trim().toLowerCase();
}

export function normalizeCallId(raw?: string | null): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9:_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 72);
}

export function buildDmCallId(handleA: string, handleB: string): string {
  const pair = [normalizeCallHandle(handleA), normalizeCallHandle(handleB)]
    .filter(Boolean)
    .sort();
  return normalizeCallId(`dm-${pair[0] || 'a'}-${pair[1] || 'b'}`);
}

export function buildCallRoomId(callId: string): string {
  return `call:${normalizeCallId(callId)}`;
}

export function buildCallInboxRoomId(handle: string): string {
  return `call-inbox:${normalizeCallHandle(handle)}`;
}

export function isCallRoomId(room?: string | null): boolean {
  if (!room) return false;
  return (
    room === CALL_LOBBY_ROOM ||
    room.startsWith('call:') ||
    room.startsWith('call-inbox:')
  );
}

export function makeCallEventId(prefix = 'ce'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function encodeCallSignal(event: CallSignalEvent): string {
  return `${CALL_EVENT_PREFIX}${JSON.stringify(event)}`;
}

export function decodeCallSignal(body?: string | null): CallSignalEvent | null {
  if (!body || !body.startsWith(CALL_EVENT_PREFIX)) return null;
  const raw = body.slice(CALL_EVENT_PREFIX.length).trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CallSignalEvent>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.type !== 'string') return null;
    if (typeof parsed.eventId !== 'string') return null;
    if (typeof parsed.callId !== 'string') return null;
    if (typeof parsed.ts !== 'number') return null;
    return parsed as CallSignalEvent;
  } catch {
    return null;
  }
}

export function isCallProtocolBody(body?: string | null): boolean {
  return Boolean(body && body.startsWith(CALL_EVENT_PREFIX));
}

export function isPolitePeer(localHandle: string, remoteHandle: string): boolean {
  return normalizeCallHandle(localHandle) < normalizeCallHandle(remoteHandle);
}

export function formatCallDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function computeAudioLevelRms(samples: Uint8Array | ArrayLike<number>): number {
  if (!samples || samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    const normalized = (samples[i] - 128) / 128;
    sumSq += normalized * normalized;
  }
  return Math.sqrt(sumSq / samples.length);
}

export function resolveCallEventTimestamp(
  eventTs: number,
  messageTimeIso?: string | null,
  fallbackNowMs = Date.now()
): number {
  if (messageTimeIso) {
    const parsed = Date.parse(messageTimeIso);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  if (Number.isFinite(eventTs) && eventTs > 0) {
    return eventTs;
  }
  return fallbackNowMs;
}

export function pruneStaleCallParticipants(
  participants: CallParticipant[],
  nowMs = Date.now(),
  ttlMs = CALL_PARTICIPANT_TTL_MS
): CallParticipant[] {
  const fresh = participants.filter((p) => nowMs - p.lastSeenAt < ttlMs);
  return fresh.length === participants.length ? participants : fresh;
}

export function reconcileCallParticipants(params: {
  existing: CallParticipant[];
  lastEventTsByHandle: Record<string, number>;
  participant?: CallParticipant;
  leavingHandle?: string;
  eventTs: number;
  source: 'local' | 'remote' | 'history';
  nowMs?: number;
  ttlMs?: number;
}): {
  participants: CallParticipant[];
  lastEventTsByHandle: Record<string, number>;
  applied: boolean;
} {
  const {
    existing,
    lastEventTsByHandle,
    participant,
    leavingHandle,
    eventTs,
    source,
    nowMs = Date.now(),
    ttlMs = CALL_PARTICIPANT_TTL_MS,
  } = params;

  const rawHandle = participant?.handle || leavingHandle || '';
  const key = normalizeCallHandle(rawHandle);
  if (!key) {
    return { participants: existing, lastEventTsByHandle, applied: false };
  }

  const prevTs = lastEventTsByHandle[key];
  if (typeof prevTs === 'number' && eventTs < prevTs) {
    return { participants: existing, lastEventTsByHandle, applied: false };
  }

  const nextTimestamps: Record<string, number> = {
    ...lastEventTsByHandle,
    [key]: eventTs,
  };

  const withoutUser = existing.filter(
    (item) => normalizeCallHandle(item.handle) !== key && nowMs - item.lastSeenAt < ttlMs
  );

  if (leavingHandle || !participant) {
    return {
      participants: withoutUser,
      lastEventTsByHandle: nextTimestamps,
      applied: true,
    };
  }

  if (source === 'history' && nowMs - eventTs >= ttlMs) {
    return {
      participants: withoutUser,
      lastEventTsByHandle: nextTimestamps,
      applied: false,
    };
  }

  const lastSeenAt = source === 'history' ? eventTs : nowMs;
  const previous = existing.find((p) => normalizeCallHandle(p.handle) === key);

  return {
    participants: [
      ...withoutUser,
      {
        ...participant,
        id: participant.id || rawHandle,
        name: participant.name || previous?.name || rawHandle,
        handle: participant.handle || rawHandle,
        speaking: previous?.speaking ?? participant.speaking ?? false,
        lastSeenAt,
      },
    ],
    lastEventTsByHandle: nextTimestamps,
    applied: true,
  };
}

export function resolveCallActivityByHandle(params: {
  participantsByCallId: Record<string, CallParticipant[]>;
  metaByCallId: Record<string, { kind: CallKind; label: string }>;
}): Map<string, NonNullable<MakerProfile['callActivity']>> {
  const { participantsByCallId, metaByCallId } = params;
  const bestByHandle = new Map<
    string,
    { activity: NonNullable<MakerProfile['callActivity']>; lastSeenAt: number }
  >();

  for (const [rawCallId, list] of Object.entries(participantsByCallId)) {
    const callId = normalizeCallId(rawCallId);
    const meta = metaByCallId[callId] ?? {
      kind: (callId.startsWith('vc-') ? 'voice' : 'dm') as CallKind,
      label:
        VOICE_CHANNELS.find((vc) => vc.id === callId)?.name ||
        (callId.startsWith('vc-') ? 'Voice Channel' : 'In a call'),
    };
    for (const p of list) {
      const key = normalizeCallHandle(p.handle);
      if (!key) continue;
      const prev = bestByHandle.get(key);
      if (!prev || p.lastSeenAt > prev.lastSeenAt) {
        bestByHandle.set(key, {
          lastSeenAt: p.lastSeenAt,
          activity: {
            callId,
            kind: meta.kind,
            label: meta.label,
            isVideo: p.videoEnabled,
            isScreenSharing: p.screenSharing,
          },
        });
      }
    }
  }

  const out = new Map<string, NonNullable<MakerProfile['callActivity']>>();
  for (const [handle, record] of bestByHandle.entries()) {
    out.set(handle, record.activity);
  }
  return out;
}

export function describeMediaError(
  error: unknown,
  requested: 'audio' | 'video' | 'audio-video' | 'screen',
  options?: { frameBlocked?: boolean; isFallbackAudioOnly?: boolean }
): string {
  const errObj =
    error && typeof error === 'object'
      ? (error as { name?: string; message?: string })
      : null;
  const name = (errObj?.name || '').trim();
  const message = (errObj?.message || '').toLowerCase();
  const policyBlocked =
    Boolean(options?.frameBlocked) ||
    message.includes('permissions policy') ||
    message.includes('feature policy') ||
    message.includes('disallowed by');

  const deviceLabel =
    requested === 'screen'
      ? 'screen sharing'
      : requested === 'video'
      ? 'camera'
      : requested === 'audio-video'
      ? 'microphone and camera'
      : 'microphone';
  const suffix = options?.isFallbackAudioOnly
    ? ' — joined with audio only.'
    : requested === 'video' || requested === 'screen'
    ? '.'
    : ' — joined muted.';

  if (policyBlocked) {
    if (requested === 'screen') {
      return 'Screen sharing is disabled in this preview frame. Open the app in a new tab to share your screen.';
    }
    return `${deviceLabel[0].toUpperCase()}${deviceLabel.slice(1)} access is disabled in this preview frame. Open the app in a new tab to allow it${suffix}`;
  }

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    if (requested === 'screen') {
      return message.includes('system')
        ? 'Screen recording permission is blocked in your system settings.'
        : 'Screen sharing permission was denied. Allow screen recording and try again.';
    }
    return `${deviceLabel[0].toUpperCase()}${deviceLabel.slice(1)} permission was denied. Allow access in your browser site settings and tap ${requested === 'video' ? 'Video' : 'Mic'} to retry${suffix}`;
  }

  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return requested === 'screen'
      ? 'No screen or window available to share.'
      : `No ${deviceLabel} detected on this device${suffix}`;
  }

  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return requested === 'screen'
      ? 'Could not capture your screen — another app may be blocking it.'
      : `${deviceLabel[0].toUpperCase()}${deviceLabel.slice(1)} is busy in another app or tab${suffix}`;
  }

  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return requested === 'screen'
      ? 'Your display does not support the requested screen-share settings.'
      : `Your ${deviceLabel} doesn't match the requested settings${suffix}`;
  }

  if (name === 'SecurityError') {
    return `${deviceLabel[0].toUpperCase()}${deviceLabel.slice(1)} requires HTTPS and browser permission${suffix}`;
  }

  return `Could not access ${deviceLabel}${suffix}`;
}

const VALID_CALL_LOG_OUTCOMES = new Set<CallLogOutcome>([
  'missed',
  'declined',
  'cancelled',
  'busy',
  'ended',
]);

export function encodeCallLog(data: CallLogData): string {
  return `${CALL_LOG_PREFIX}${JSON.stringify(data)}`;
}

export function extractCallLogFromText(rawText?: string | null): {
  cleanText: string;
  callLog?: CallLogData;
} {
  const text = rawText || '';
  const idx = text.indexOf(CALL_LOG_PREFIX);
  if (idx < 0) {
    return { cleanText: text };
  }
  const before = text.slice(0, idx).trim();
  const after = text.slice(idx + CALL_LOG_PREFIX.length).trim();
  try {
    const parsed = JSON.parse(after) as Partial<CallLogData>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.callId !== 'string' ||
      typeof parsed.outcome !== 'string' ||
      !VALID_CALL_LOG_OUTCOMES.has(parsed.outcome as CallLogOutcome) ||
      typeof parsed.callerHandle !== 'string' ||
      typeof parsed.calleeHandle !== 'string'
    ) {
      return { cleanText: before };
    }
    return {
      cleanText: before,
      callLog: {
        callId: normalizeCallId(parsed.callId),
        outcome: parsed.outcome as CallLogOutcome,
        video: Boolean(parsed.video),
        callerHandle: parsed.callerHandle,
        callerName: parsed.callerName || parsed.callerHandle,
        calleeHandle: parsed.calleeHandle,
        calleeName: parsed.calleeName || parsed.calleeHandle,
        ...(typeof parsed.durationSec === 'number' && Number.isFinite(parsed.durationSec)
          ? { durationSec: Math.max(0, Math.floor(parsed.durationSec)) }
          : {}),
        ts: typeof parsed.ts === 'number' && Number.isFinite(parsed.ts) ? parsed.ts : Date.now(),
      },
    };
  } catch {
    return { cleanText: before };
  }
}

export interface CallLogCopy {
  headline: string;
  detail: string;
  badge: string;
  ctaLabel: string;
  tone: 'alert' | 'muted' | 'positive';
  direction: 'incoming' | 'outgoing';
}

export function getCallLogCopy(log: CallLogData, viewerHandle: string): CallLogCopy {
  const viewerKey = normalizeCallHandle(viewerHandle);
  const isCaller = viewerKey && normalizeCallHandle(log.callerHandle) === viewerKey;
  const mediaLabel = log.video ? 'Video call' : 'Voice call';
  const otherHandle = isCaller ? log.calleeHandle : log.callerHandle;
  const durationLabel =
    typeof log.durationSec === 'number' && log.durationSec > 0
      ? formatCallDuration(log.durationSec)
      : '00:00';

  if (log.outcome === 'missed') {
    return isCaller
      ? {
          headline: `You tried calling @${otherHandle}`,
          detail: 'No answer',
          badge: `${mediaLabel} · Missed`,
          ctaLabel: 'Call again',
          tone: 'alert',
          direction: 'outgoing',
        }
      : {
          headline: `@${otherHandle} tried calling you`,
          detail: 'There was no answer',
          badge: `${mediaLabel} · Missed`,
          ctaLabel: 'Call back',
          tone: 'alert',
          direction: 'incoming',
        };
  }

  if (log.outcome === 'declined') {
    return isCaller
      ? {
          headline: `@${otherHandle} declined your call`,
          detail: 'Call was declined',
          badge: `${mediaLabel} · Declined`,
          ctaLabel: 'Try again',
          tone: 'muted',
          direction: 'outgoing',
        }
      : {
          headline: `You declined @${otherHandle}'s call`,
          detail: 'Call declined',
          badge: `${mediaLabel} · Declined`,
          ctaLabel: 'Call back',
          tone: 'muted',
          direction: 'incoming',
        };
  }

  if (log.outcome === 'busy') {
    return isCaller
      ? {
          headline: `@${otherHandle} was in another call`,
          detail: 'Line was busy',
          badge: `${mediaLabel} · Busy`,
          ctaLabel: 'Call again',
          tone: 'muted',
          direction: 'outgoing',
        }
      : {
          headline: `@${otherHandle} tried calling while you were busy`,
          detail: 'You were in another call',
          badge: `${mediaLabel} · Missed`,
          ctaLabel: 'Call back',
          tone: 'alert',
          direction: 'incoming',
        };
  }

  if (log.outcome === 'cancelled') {
    return isCaller
      ? {
          headline: `You cancelled a call to @${otherHandle}`,
          detail: 'Ended before answer',
          badge: `${mediaLabel} · Cancelled`,
          ctaLabel: 'Call again',
          tone: 'muted',
          direction: 'outgoing',
        }
      : {
          headline: `@${otherHandle} tried calling you`,
          detail: 'Hung up before you answered',
          badge: `${mediaLabel} · Missed`,
          ctaLabel: 'Call back',
          tone: 'alert',
          direction: 'incoming',
        };
  }

  return {
    headline: `${mediaLabel} with @${otherHandle}`,
    detail: `Lasted ${durationLabel}`,
    badge: durationLabel,
    ctaLabel: 'Call again',
    tone: 'positive',
    direction: isCaller ? 'outgoing' : 'incoming',
  };
}

export function getCallLogPreviewText(log: CallLogData, viewerHandle: string): string {
  const viewerKey = normalizeCallHandle(viewerHandle);
  const isCaller = viewerKey && normalizeCallHandle(log.callerHandle) === viewerKey;
  const kind = log.video ? 'video call' : 'call';
  if (log.outcome === 'ended') {
    const dur =
      typeof log.durationSec === 'number' && log.durationSec > 0
        ? ` · ${formatCallDuration(log.durationSec)}`
        : '';
    return `${log.video ? 'Video call' : 'Voice call'}${dur}`;
  }
  if (log.outcome === 'missed' || (log.outcome === 'cancelled' && !isCaller)) {
    return isCaller ? `No answer · ${kind}` : `Missed ${kind} from @${log.callerHandle}`;
  }
  if (log.outcome === 'declined') {
    return isCaller ? `Declined ${kind}` : `You declined a ${kind}`;
  }
  if (log.outcome === 'busy') {
    return isCaller ? `Busy · ${kind}` : `Missed ${kind} while busy`;
  }
  return `Cancelled ${kind}`;
}

export interface RemoteMediaTrackDescriptor<T = unknown> {
  trackId: string;
  kind: 'audio' | 'video';
  streamId?: string;
  order: number;
  ref: T;
}

export function demuxRemoteMediaTracks<T>(params: {
  tracks: RemoteMediaTrackDescriptor<T>[];
  mediaMeta?: CallMediaMeta;
  participant?: Pick<CallParticipant, 'videoEnabled' | 'screenSharing' | 'screenStreamId'>;
}): {
  cameraAudio: T[];
  cameraVideo: T[];
  screenAudio: T[];
  screenVideo: T[];
} {
  const { tracks, mediaMeta, participant } = params;
  const effectiveScreenStreamId = mediaMeta?.screenStreamId || participant?.screenStreamId;
  const effectiveScreenTrackId = mediaMeta?.screenTrackId;
  const effectiveCameraStreamId = mediaMeta?.cameraStreamId;
  const effectiveCameraTrackId = mediaMeta?.cameraTrackId;

  const cameraAudio: T[] = [];
  const screenAudio: T[] = [];
  const cameraVideo: T[] = [];
  const screenVideo: T[] = [];

  const sortedVideos = tracks
    .filter((t) => t.kind === 'video')
    .slice()
    .sort((a, b) => a.order - b.order);

  const screenTrackIds = new Set<string>();
  const cameraTrackIds = new Set<string>();
  const unmatchedVideos: RemoteMediaTrackDescriptor<T>[] = [];

  for (const vid of sortedVideos) {
    const isExplicitScreen =
      (Boolean(effectiveScreenTrackId) && vid.trackId === effectiveScreenTrackId) ||
      (Boolean(effectiveScreenStreamId) && vid.streamId === effectiveScreenStreamId);
    const isExplicitCamera =
      (Boolean(effectiveCameraTrackId) && vid.trackId === effectiveCameraTrackId) ||
      (Boolean(effectiveCameraStreamId) && vid.streamId === effectiveCameraStreamId);

    if (isExplicitScreen && !isExplicitCamera) {
      screenTrackIds.add(vid.trackId);
      screenVideo.push(vid.ref);
    } else if (isExplicitCamera && !isExplicitScreen) {
      cameraTrackIds.add(vid.trackId);
      cameraVideo.push(vid.ref);
    } else {
      unmatchedVideos.push(vid);
    }
  }

  for (const vid of unmatchedVideos) {
    const wantsScreen = Boolean(
      participant?.screenSharing || effectiveScreenStreamId || effectiveScreenTrackId
    );
    const wantsCamera = Boolean(
      participant?.videoEnabled || effectiveCameraStreamId || effectiveCameraTrackId
    );

    if (wantsScreen && !wantsCamera) {
      screenTrackIds.add(vid.trackId);
      screenVideo.push(vid.ref);
    } else if (wantsScreen && cameraVideo.length > 0 && screenVideo.length === 0) {
      screenTrackIds.add(vid.trackId);
      screenVideo.push(vid.ref);
    } else if (wantsScreen && wantsCamera && unmatchedVideos.length >= 2 && vid !== unmatchedVideos[0]) {
      screenTrackIds.add(vid.trackId);
      screenVideo.push(vid.ref);
    } else {
      cameraTrackIds.add(vid.trackId);
      cameraVideo.push(vid.ref);
    }
  }

  for (const t of tracks) {
    if (t.kind !== 'audio') continue;
    const isScreenAudio = Boolean(
      effectiveScreenStreamId && t.streamId && t.streamId === effectiveScreenStreamId
    );
    if (isScreenAudio) {
      screenAudio.push(t.ref);
    } else {
      cameraAudio.push(t.ref);
    }
  }

  return {
    cameraAudio,
    cameraVideo,
    screenAudio,
    screenVideo,
  };
}
