import type {
  MakerProfile,
  WatchAmbientMode,
  WatchChatMessage,
  WatchParticipant,
  WatchParty,
  WatchPlaybackState,
  WatchProtocolEvent,
  WatchQueueItem,
  WatchSessionItem,
} from '../types/studio';

export const WATCH_EVENT_PREFIX = '[[wt:v1]]';
export const DEFAULT_WATCH_PARTY_CODE = 'studio-lounge';
export const WATCH_LOBBY_ROOM = 'watch-lobby';
export const WATCH_PARTIES_STORAGE_KEY = 'progress_watch_parties_v1';
export const WATCH_PARTICIPANT_TTL_MS = 90_000;

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const DIRECT_VIDEO_EXT_RE = /\.(mp4|webm|ogg|ogv|mov|m4v)(?:$|[?#])/i;

export const WATCH_CATEGORIES = [
  'Visuals & Audio',
  'Movie Night',
  'Music Videos',
  'Tech Talk',
  'Design Critique',
  'Chill',
] as const;

export const AMBIENT_PRESETS: Array<{
  id: string;
  title: string;
  category: string;
  durationSec: number;
  visualMode: WatchAmbientMode;
  accentHex: string;
}> = [
  {
    id: 'amb-terrain',
    title: 'Topographic Elevation & Ambient Synth Live',
    category: 'Visuals & Audio',
    durationSec: 240,
    visualMode: 'terrain',
    accentHex: '#E2B714',
  },
  {
    id: 'amb-osc',
    title: 'Modular Oscilloscope Harmonics #09',
    category: 'Visuals & Audio',
    durationSec: 195,
    visualMode: 'oscilloscope',
    accentHex: '#D9482B',
  },
  {
    id: 'amb-type',
    title: 'Kinetic Swiss Grid Motion Study',
    category: 'Design Critique',
    durationSec: 160,
    visualMode: 'typography',
    accentHex: '#88C0D0',
  },
  {
    id: 'amb-lattice',
    title: 'SDF Perspective Lattice Walkthrough',
    category: 'Tech Talk',
    durationSec: 210,
    visualMode: 'lattice',
    accentHex: '#4ADE80',
  },
];

export type ParsedWatchMedia =
  | {
      ok: true;
      sourceType: 'youtube';
      youtubeId: string;
      sourceUrl: string;
      thumbnailUrl: string;
      startSec: number;
      suggestedTitle: string;
    }
  | {
      ok: true;
      sourceType: 'video';
      sourceUrl: string;
      startSec: number;
      suggestedTitle: string;
    }
  | {
      ok: false;
      error: string;
    };

function parseYouTubeStartTime(raw: string | null): number {
  if (!raw) return 0;
  const cleaned = raw.trim().toLowerCase();
  if (/^\d+$/.test(cleaned)) {
    return Math.min(86400, Number(cleaned));
  }
  const match = cleaned.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!match) return 0;
  const hours = Number(match[1] || 0);
  const mins = Number(match[2] || 0);
  const secs = Number(match[3] || 0);
  return Math.min(86400, hours * 3600 + mins * 60 + secs);
}

function titleFromVideoUrl(parsed: URL): string {
  const seg = parsed.pathname.split('/').filter(Boolean).pop() || '';
  if (!seg) return 'Direct Video Stream';
  const stripped = decodeURIComponent(seg).replace(/\.[a-z0-9]{2,5}$/i, '');
  const readable = stripped.replace(/[-_]+/g, ' ').trim();
  return readable ? readable.slice(0, 80) : 'Direct Video Stream';
}

export function extractYouTubeVideoId(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  let candidate: string | null = null;

  if (host === 'youtu.be') {
    candidate = parsed.pathname.split('/').filter(Boolean)[0] || null;
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (parsed.pathname === '/watch') {
      candidate = parsed.searchParams.get('v');
    } else {
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live' || parts[0] === 'v')
      ) {
        candidate = parts[1];
      }
    }
  }

  return candidate && YOUTUBE_ID_RE.test(candidate) ? candidate : null;
}

export function parseWatchMediaUrl(rawInput: string): ParsedWatchMedia {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste a YouTube link or direct video URL.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Enter a valid https:// URL.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Only http:// and https:// links are allowed.' };
  }

  const youtubeId = extractYouTubeVideoId(parsed);
  if (youtubeId) {
    const startSec = parseYouTubeStartTime(
      parsed.searchParams.get('t') || parsed.searchParams.get('start')
    );
    return {
      ok: true,
      sourceType: 'youtube',
      youtubeId,
      sourceUrl: `https://www.youtube.com/watch?v=${youtubeId}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`,
      startSec,
      suggestedTitle: `YouTube · ${youtubeId}`,
    };
  }

  if (DIRECT_VIDEO_EXT_RE.test(parsed.pathname + parsed.search)) {
    return {
      ok: true,
      sourceType: 'video',
      sourceUrl: parsed.toString(),
      startSec: 0,
      suggestedTitle: titleFromVideoUrl(parsed),
    };
  }

  return {
    ok: false,
    error: 'Use a YouTube URL or a direct .mp4, .webm, .ogg, or .mov link.',
  };
}

export function buildSafeYouTubeEmbedUrl(youtubeId: string, startSec = 0): string | null {
  if (!YOUTUBE_ID_RE.test(youtubeId)) return null;
  const params = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
    enablejsapi: '1',
  });
  if (startSec > 0) {
    params.set('start', String(Math.floor(startSec)));
  }
  return `https://www.youtube-nocookie.com/embed/${youtubeId}?${params.toString()}`;
}

export function isSafeHttpUrl(raw?: string | null): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
}

export function generateRoomCode(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `wt-${suffix}`;
}

export function buildWatchRoomId(code: string): string {
  const normalized = normalizeRoomCode(code) || DEFAULT_WATCH_PARTY_CODE;
  return `watch:${normalized}`;
}

export function buildWatchInviteUrl(code: string): string {
  const normalized = normalizeRoomCode(code) || DEFAULT_WATCH_PARTY_CODE;
  if (typeof window === 'undefined') return `?watch=${normalized}`;
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('watch', normalized);
  return url.toString();
}

export function makeWatchEventId(prefix = 'evt'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function encodeWatchEvent(event: WatchProtocolEvent): string {
  return `${WATCH_EVENT_PREFIX}${JSON.stringify(event)}`;
}

export function decodeWatchEvent(body?: string | null): WatchProtocolEvent | null {
  if (!body || !body.startsWith(WATCH_EVENT_PREFIX)) return null;
  const jsonPart = body.slice(WATCH_EVENT_PREFIX.length).trim();
  if (!jsonPart) return null;
  try {
    const parsed = JSON.parse(jsonPart) as Partial<WatchProtocolEvent>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.type !== 'string' || typeof parsed.eventId !== 'string') return null;
    if (typeof parsed.roomCode !== 'string' || typeof parsed.ts !== 'number') return null;
    return parsed as WatchProtocolEvent;
  } catch {
    return null;
  }
}

export function isWatchProtocolBody(body?: string | null): boolean {
  return Boolean(body && body.startsWith(WATCH_EVENT_PREFIX));
}

export const WATCH_INVITE_PREFIX = '[[wt-invite:v1]]';

export function buildWatchInviteData(
  party: WatchParty,
  viewerCount?: number
): {
  partyCode: string;
  partyTitle: string;
  category?: string;
  mediaTitle?: string;
  sourceType?: WatchParty['queue'][number]['sourceType'];
  thumbnailUrl?: string;
  hostHandle?: string;
  viewerCount?: number;
} {
  const currentItem =
    party.queue.find((q) => q.id === party.playback.currentItemId) ??
    party.queue[0] ??
    null;
  return {
    partyCode: normalizeRoomCode(party.code) || DEFAULT_WATCH_PARTY_CODE,
    partyTitle: party.title.slice(0, 80),
    category: party.category || undefined,
    mediaTitle: currentItem?.title ? currentItem.title.slice(0, 100) : undefined,
    sourceType: currentItem?.sourceType,
    thumbnailUrl:
      currentItem?.thumbnailUrl && isSafeHttpUrl(currentItem.thumbnailUrl)
        ? currentItem.thumbnailUrl
        : undefined,
    hostHandle: party.hostHandle || undefined,
    viewerCount: typeof viewerCount === 'number' ? Math.max(0, Math.floor(viewerCount)) : undefined,
  };
}

export function encodeWatchInvite(invite: {
  partyCode: string;
  partyTitle: string;
  category?: string;
  mediaTitle?: string;
  sourceType?: WatchParty['queue'][number]['sourceType'];
  thumbnailUrl?: string;
  hostHandle?: string;
  viewerCount?: number;
}): string {
  const safeCode = normalizeRoomCode(invite.partyCode) || DEFAULT_WATCH_PARTY_CODE;
  const payload = {
    partyCode: safeCode,
    partyTitle: String(invite.partyTitle || 'Watch Party').slice(0, 80),
    ...(invite.category ? { category: String(invite.category).slice(0, 40) } : {}),
    ...(invite.mediaTitle ? { mediaTitle: String(invite.mediaTitle).slice(0, 100) } : {}),
    ...(invite.sourceType ? { sourceType: invite.sourceType } : {}),
    ...(invite.thumbnailUrl && isSafeHttpUrl(invite.thumbnailUrl)
      ? { thumbnailUrl: invite.thumbnailUrl }
      : {}),
    ...(invite.hostHandle ? { hostHandle: String(invite.hostHandle).slice(0, 40) } : {}),
    ...(typeof invite.viewerCount === 'number'
      ? { viewerCount: Math.max(0, Math.floor(invite.viewerCount)) }
      : {}),
  };
  return `${WATCH_INVITE_PREFIX}${JSON.stringify(payload)}`;
}

export function extractWatchInviteFromText(rawText?: string | null): {
  cleanText: string;
  watchInvite?: {
    partyCode: string;
    partyTitle: string;
    category?: string;
    mediaTitle?: string;
    sourceType?: WatchParty['queue'][number]['sourceType'];
    thumbnailUrl?: string;
    hostHandle?: string;
    viewerCount?: number;
  };
} {
  const text = String(rawText || '').trim();
  if (!text) return { cleanText: '' };

  const idx = text.indexOf(WATCH_INVITE_PREFIX);
  if (idx === -1) return { cleanText: text };

  const before = text.slice(0, idx).trim();
  const after = text.slice(idx + WATCH_INVITE_PREFIX.length).trim();

  try {
    const parsed = JSON.parse(after) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return { cleanText: text };
    const code = normalizeRoomCode(String(parsed.partyCode || ''));
    const title = String(parsed.partyTitle || '').trim();
    if (!code || !title) return { cleanText: text };

    const rawSource = parsed.sourceType;
    const sourceType =
      rawSource === 'youtube' || rawSource === 'video' || rawSource === 'ambient'
        ? rawSource
        : undefined;
    const thumb =
      typeof parsed.thumbnailUrl === 'string' && isSafeHttpUrl(parsed.thumbnailUrl)
        ? parsed.thumbnailUrl
        : undefined;

    return {
      cleanText: before,
      watchInvite: {
        partyCode: code,
        partyTitle: title.slice(0, 80),
        category: typeof parsed.category === 'string' ? parsed.category.slice(0, 40) : undefined,
        mediaTitle: typeof parsed.mediaTitle === 'string' ? parsed.mediaTitle.slice(0, 100) : undefined,
        sourceType,
        thumbnailUrl: thumb,
        hostHandle: typeof parsed.hostHandle === 'string' ? parsed.hostHandle.slice(0, 40) : undefined,
        viewerCount:
          typeof parsed.viewerCount === 'number' && Number.isFinite(parsed.viewerCount)
            ? Math.max(0, Math.floor(parsed.viewerCount))
            : undefined,
      },
    };
  } catch {
    return { cleanText: text };
  }
}

export function seedSessionsToDefaultParty(sessions: WatchSessionItem[]): WatchParty {
  const queue: WatchQueueItem[] = sessions.map((s, idx) => ({
    id: s.id,
    title: s.title,
    sourceType: 'ambient',
    visualMode: s.visualMode,
    accentHex: s.accentHex,
    thumbnailUrl: s.thumbnailUrl,
    durationSec: s.durationSec,
    addedByHandle: s.hostHandle,
    addedByName: s.hostName,
    addedAt: 1700000000000 + idx * 1000,
  }));

  return {
    code: DEFAULT_WATCH_PARTY_CODE,
    title: 'Studio Lounge',
    category: 'Visuals & Audio',
    hostId: 'm1',
    hostName: sessions[0]?.hostName || 'Studio Host',
    hostHandle: sessions[0]?.hostHandle || 'kaelen',
    createdAt: 1700000000000,
    isDefault: true,
    queue,
    playback: {
      currentItemId: queue[0]?.id ?? null,
      isPlaying: true,
      elapsedSec: 18,
      updatedAt: Date.now(),
      updatedByHandle: sessions[0]?.hostHandle || 'kaelen',
    },
  };
}

export function computeSyncedElapsed(
  playback: WatchPlaybackState,
  durationSec: number,
  nowMs = Date.now()
): number {
  const base = Math.max(0, playback.elapsedSec || 0);
  if (!playback.isPlaying) {
    return durationSec > 0 ? Math.min(durationSec, base) : base;
  }
  const deltaSec = Math.max(0, (nowMs - (playback.updatedAt || nowMs)) / 1000);
  const raw = base + deltaSec;
  if (durationSec > 0) {
    return Math.min(durationSec, raw);
  }
  return raw;
}

export function applyWatchEventToParty(
  party: WatchParty,
  event: WatchProtocolEvent
): WatchParty {
  if (normalizeRoomCode(event.roomCode) !== normalizeRoomCode(party.code)) {
    return party;
  }

  switch (event.type) {
    case 'party_end': {
      return {
        ...party,
        ended: true,
        playback: {
          ...party.playback,
          isPlaying: false,
          updatedAt: Math.max(party.playback.updatedAt, event.ts),
          updatedByHandle: event.byHandle,
        },
      };
    }

    case 'playback': {
      // Last-write-wins: ignore older playback updates so reconnects/races don't jump backwards.
      if (event.playback.updatedAt < party.playback.updatedAt) {
        return party;
      }
      return {
        ...party,
        playback: event.playback,
      };
    }

    case 'queue_add': {
      // Idempotent create: skip duplicates by item.id
      const alreadyExists = party.queue.some((q) => q.id === event.item.id);
      const nextQueue = alreadyExists ? party.queue : [...party.queue, event.item];
      if (event.playNow) {
        if (event.ts < party.playback.updatedAt) {
          return { ...party, queue: nextQueue };
        }
        return {
          ...party,
          queue: nextQueue,
          playback: {
            currentItemId: event.item.id,
            isPlaying: true,
            elapsedSec: 0,
            updatedAt: event.ts,
            updatedByHandle: event.item.addedByHandle,
          },
        };
      }
      const nextCurrent = party.playback.currentItemId ?? event.item.id;
      return {
        ...party,
        queue: nextQueue,
        playback:
          party.playback.currentItemId === nextCurrent
            ? party.playback
            : { ...party.playback, currentItemId: nextCurrent },
      };
    }

    case 'queue_remove': {
      const idx = party.queue.findIndex((q) => q.id === event.itemId);
      if (idx === -1) return party;
      const nextQueue = party.queue.filter((q) => q.id !== event.itemId);
      if (party.playback.currentItemId !== event.itemId) {
        return { ...party, queue: nextQueue };
      }
      const fallback = nextQueue[idx] ?? nextQueue[0] ?? null;
      return {
        ...party,
        queue: nextQueue,
        playback: {
          currentItemId: fallback?.id ?? null,
          isPlaying: Boolean(fallback) && party.playback.isPlaying,
          elapsedSec: 0,
          updatedAt: Math.max(party.playback.updatedAt, event.ts),
          updatedByHandle: event.byHandle,
        },
      };
    }

    case 'queue_move': {
      const idx = party.queue.findIndex((q) => q.id === event.itemId);
      if (idx === -1) return party;
      const targetIdx = event.direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= party.queue.length) return party;
      const nextQueue = [...party.queue];
      const [moved] = nextQueue.splice(idx, 1);
      nextQueue.splice(targetIdx, 0, moved);
      return { ...party, queue: nextQueue };
    }

    default:
      return party;
  }
}

export function getNextQueueItem(
  queue: WatchQueueItem[],
  currentItemId: string | null
): WatchQueueItem | null {
  if (queue.length === 0) return null;
  if (!currentItemId) return queue[0];
  const idx = queue.findIndex((q) => q.id === currentItemId);
  if (idx === -1) return queue[0];
  return queue[idx + 1] ?? null;
}

export function sanitizeQueueItemForSync(item: WatchQueueItem): WatchQueueItem | null {
  if (item.sourceType === 'ambient') {
    return item;
  }
  if (item.sourceType === 'youtube') {
    if (!item.youtubeId || !YOUTUBE_ID_RE.test(item.youtubeId)) return null;
    return {
      ...item,
      sourceUrl: `https://www.youtube.com/watch?v=${item.youtubeId}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${item.youtubeId}/hqdefault.jpg`,
    };
  }
  if (item.sourceType === 'video') {
    if (!isSafeHttpUrl(item.sourceUrl)) return null;
    return item;
  }
  return null;
}

export function pruneStaleParticipants(
  participants: WatchParticipant[],
  nowMs = Date.now(),
  ttlMs = WATCH_PARTICIPANT_TTL_MS
): WatchParticipant[] {
  const fresh = participants.filter((p) => nowMs - p.lastSeenAt < ttlMs);
  return fresh.length === participants.length ? participants : fresh;
}

export function resolvePresenceEventTimestamp(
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

export function reconcilePresenceEvent(params: {
  existing: WatchParticipant[];
  lastEventTsByHandle: Record<string, number>;
  event: Extract<WatchProtocolEvent, { type: 'presence' }>;
  source: 'local' | 'remote' | 'history';
  messageTimeIso?: string | null;
  nowMs?: number;
  ttlMs?: number;
}): {
  participants: WatchParticipant[];
  lastEventTsByHandle: Record<string, number>;
  applied: boolean;
} {
  const {
    existing,
    lastEventTsByHandle,
    event,
    source,
    messageTimeIso,
    nowMs = Date.now(),
    ttlMs = WATCH_PARTICIPANT_TTL_MS,
  } = params;

  const participant = event.participant;
  const rawHandle = (participant?.handle || '').trim();
  if (!rawHandle) {
    return { participants: existing, lastEventTsByHandle, applied: false };
  }
  const key = rawHandle.toLowerCase();

  // Server message timestamp prevents clock skew between users from dropping valid joins/leaves.
  const eventTs = resolvePresenceEventTimestamp(event.ts, messageTimeIso, nowMs);
  const prevTs = lastEventTsByHandle[key];
  if (typeof prevTs === 'number' && eventTs < prevTs) {
    // Ignore older event so out-of-order history never resurrects a user who already left.
    return { participants: existing, lastEventTsByHandle, applied: false };
  }

  const freshWithoutUser = existing.filter(
    (item) => item.handle.toLowerCase() !== key && nowMs - item.lastSeenAt < ttlMs
  );

  const nextTimestamps: Record<string, number> = {
    ...lastEventTsByHandle,
    [key]: eventTs,
  };

  if (event.leaving) {
    return {
      participants: freshWithoutUser,
      lastEventTsByHandle: nextTimestamps,
      applied: true,
    };
  }

  // History entries keep their true event timestamp so stale sessions expire accurately.
  if (source === 'history' && nowMs - eventTs >= ttlMs) {
    return {
      participants: freshWithoutUser,
      lastEventTsByHandle: nextTimestamps,
      applied: false,
    };
  }

  // Anchor live local/remote presence receipts to local clock so minor clock skew won't expire them early.
  const lastSeenAt = source === 'history' ? eventTs : nowMs;

  return {
    participants: [
      ...freshWithoutUser,
      {
        id: participant.id || rawHandle,
        name: participant.name || rawHandle,
        handle: rawHandle,
        lastSeenAt,
      },
    ],
    lastEventTsByHandle: nextTimestamps,
    applied: true,
  };
}

function getWatchChatAuthorKey(msg: WatchChatMessage): string {
  return (msg.authorHandle || msg.authorId || '').trim().toLowerCase();
}

function watchChatContentMatches(a: WatchChatMessage, b: WatchChatMessage): boolean {
  return (
    getWatchChatAuthorKey(a) === getWatchChatAuthorKey(b) &&
    (a.text || '').trim() === (b.text || '').trim() &&
    (a.stickerUrl || '') === (b.stickerUrl || '') &&
    (a.timestampTagSec ?? null) === (b.timestampTagSec ?? null)
  );
}

/**
 * Reconciles an incoming Watch Together chat message against the current room list
 * so optimistic client messages are upgraded in-place by their echoed server message
 * instead of rendering twice.
 */
export function reconcileWatchChatMessage(
  existing: WatchChatMessage[],
  incoming: WatchChatMessage,
  options?: { replaceOptimisticId?: string; maxLength?: number }
): WatchChatMessage[] {
  const maxLength = options?.maxLength ?? 150;
  const normalizedIncoming: WatchChatMessage = {
    ...incoming,
    deliveryStatus: incoming.deliveryStatus ?? 'sent',
  };

  // Exact ID already present (e.g. REST response arrived after WS echo, or repeat poll)
  const existingByIdIdx = existing.findIndex((m) => m.id === normalizedIncoming.id);
  if (existingByIdIdx >= 0) {
    const prev = existing[existingByIdIdx];
    const replaceId = options?.replaceOptimisticId;
    // Remove the orphaned optimistic copy if both somehow exist
    if (replaceId && replaceId !== normalizedIncoming.id) {
      const cleaned = existing.filter((m) => m.id !== replaceId);
      return cleaned.length === existing.length ? existing : cleaned;
    }
    if (prev.deliveryStatus === 'sending' && normalizedIncoming.deliveryStatus !== 'sending') {
      const next = [...existing];
      next[existingByIdIdx] = {
        ...normalizedIncoming,
        authorName:
          normalizedIncoming.authorName === normalizedIncoming.authorHandle && prev.authorName
            ? prev.authorName
            : normalizedIncoming.authorName,
      };
      return next;
    }
    return existing;
  }

  // Explicit optimistic ID replacement (when REST POST returns canonical server message)
  if (options?.replaceOptimisticId) {
    const optIdx = existing.findIndex((m) => m.id === options.replaceOptimisticId);
    if (optIdx >= 0) {
      const prev = existing[optIdx];
      const next = [...existing];
      next[optIdx] = {
        ...normalizedIncoming,
        authorName:
          normalizedIncoming.authorName === normalizedIncoming.authorHandle && prev.authorName
            ? prev.authorName
            : normalizedIncoming.authorName,
      };
      return next;
    }
  }

  // Implicit optimistic match (when WS echo or poll arrives before REST POST resolves)
  if (!normalizedIncoming.isSystem && normalizedIncoming.deliveryStatus !== 'sending') {
    const optIdx = existing.findIndex(
      (m) => m.deliveryStatus === 'sending' && watchChatContentMatches(m, normalizedIncoming)
    );
    if (optIdx >= 0) {
      const prev = existing[optIdx];
      const next = [...existing];
      next[optIdx] = {
        ...normalizedIncoming,
        authorName:
          normalizedIncoming.authorName === normalizedIncoming.authorHandle && prev.authorName
            ? prev.authorName
            : normalizedIncoming.authorName,
      };
      return next;
    }
  }

  return [...existing.slice(-(maxLength - 1)), normalizedIncoming];
}

/**
 * Resolves each maker's active watch party by looking up the most recently seen
 * room presence across all parties, ensuring that when someone joins a new stream (e.g. "eee stream"),
 * an older lingering presence in "Studio Lounge" never overrides their active room.
 */
export function resolveWatchActivityByHandle(params: {
  parties: WatchParty[];
  participantsByRoom: Record<string, WatchParticipant[]>;
  activeWatchParty?: WatchParty | null;
  currentUserHandle?: string;
  isCurrentUserWatchingActiveParty?: boolean;
}): Map<string, NonNullable<MakerProfile['watchActivity']>> {
  const {
    parties,
    participantsByRoom,
    activeWatchParty,
    currentUserHandle,
    isCurrentUserWatchingActiveParty,
  } = params;

  const byHandle = new Map<
    string,
    { activity: NonNullable<MakerProfile['watchActivity']>; lastSeenAt: number }
  >();

  const partiesByCode = new Map<string, WatchParty>();
  for (const party of parties) {
    if (!party.ended) {
      partiesByCode.set(normalizeRoomCode(party.code), party);
    }
  }

  const allRoomCodes = new Set<string>([
    ...partiesByCode.keys(),
    ...Object.keys(participantsByRoom),
  ]);

  for (const rawCode of allRoomCodes) {
    const code = normalizeRoomCode(rawCode);
    if (!code) continue;
    const party = partiesByCode.get(code);
    const currentItem = party
      ? party.queue.find((q) => q.id === party.playback.currentItemId) ?? party.queue[0] ?? null
      : null;
    const roomParticipants = participantsByRoom[code] || [];
    const partyTitle = party?.title || `Party #${code}`;

    for (const participant of roomParticipants) {
      const handle = (participant.handle || '').trim().toLowerCase();
      if (!handle) continue;
      const existing = byHandle.get(handle);
      if (!existing || participant.lastSeenAt > existing.lastSeenAt) {
        byHandle.set(handle, {
          lastSeenAt: participant.lastSeenAt,
          activity: {
            partyCode: code,
            partyTitle,
            mediaTitle: currentItem?.title,
            sourceType: currentItem?.sourceType,
            thumbnailUrl: currentItem?.thumbnailUrl,
            isPlaying: party ? Boolean(party.playback.isPlaying) : true,
          },
        });
      }
    }
  }

  // Ensure current user reflects active Watch Together room if currently viewing or popped out
  if (isCurrentUserWatchingActiveParty && activeWatchParty && currentUserHandle) {
    const handle = currentUserHandle.trim().toLowerCase();
    if (handle) {
      const currentItem =
        activeWatchParty.queue.find((q) => q.id === activeWatchParty.playback.currentItemId) ??
        activeWatchParty.queue[0] ??
        null;
      byHandle.set(handle, {
        lastSeenAt: Date.now(),
        activity: {
          partyCode: normalizeRoomCode(activeWatchParty.code),
          partyTitle: activeWatchParty.title,
          mediaTitle: currentItem?.title,
          sourceType: currentItem?.sourceType,
          thumbnailUrl: currentItem?.thumbnailUrl,
          isPlaying: Boolean(activeWatchParty.playback.isPlaying),
        },
      });
    }
  }

  const result = new Map<string, NonNullable<MakerProfile['watchActivity']>>();
  for (const [handle, record] of byHandle.entries()) {
    result.set(handle, record.activity);
  }
  return result;
}


