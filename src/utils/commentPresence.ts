export const POST_ACTIVITY_ROOM = 'studio-post-activity-v1';
export const POST_COMMENTING_PREFIX = '[[commenting:v1]]';
export const COMMENTING_TTL_MS = 6_500;
export const MAX_COMMENTING_USERNAME_LEN = 12;

export interface CommentingPresenceUser {
  pinId: string;
  handle: string;
  name: string;
  avatarColor: string;
  avatarInitials: string;
  avatarImageUrl?: string;
  avatarSticker?: string;
  sessionId: string;
  updatedAt: number;
}

export interface CommentingProtocolEvent {
  eventId: string;
  pinId: string;
  handle: string;
  name: string;
  avatarColor: string;
  avatarInitials: string;
  avatarImageUrl?: string;
  avatarSticker?: string;
  sessionId: string;
  active: boolean;
  ts: number;
}

export function makeCommentingEventId(): string {
  return `cmt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function encodeCommentingEvent(event: CommentingProtocolEvent): string {
  return `${POST_COMMENTING_PREFIX}${JSON.stringify(event)}`;
}

export function decodeCommentingEvent(body?: string | null): CommentingProtocolEvent | null {
  if (!body || !body.startsWith(POST_COMMENTING_PREFIX)) return null;
  const raw = body.slice(POST_COMMENTING_PREFIX.length).trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CommentingProtocolEvent>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.eventId !== 'string' ||
      typeof parsed.pinId !== 'string' ||
      typeof parsed.handle !== 'string' ||
      typeof parsed.active !== 'boolean' ||
      typeof parsed.ts !== 'number'
    ) {
      return null;
    }
    return {
      eventId: parsed.eventId,
      pinId: parsed.pinId,
      handle: parsed.handle,
      name: typeof parsed.name === 'string' && parsed.name ? parsed.name : parsed.handle,
      avatarColor:
        typeof parsed.avatarColor === 'string' && parsed.avatarColor
          ? parsed.avatarColor
          : '#5B6270',
      avatarInitials:
        typeof parsed.avatarInitials === 'string' && parsed.avatarInitials
          ? parsed.avatarInitials
          : parsed.handle.slice(0, 2).toUpperCase(),
      ...(typeof parsed.avatarImageUrl === 'string' && parsed.avatarImageUrl
        ? { avatarImageUrl: parsed.avatarImageUrl }
        : {}),
      ...(typeof parsed.avatarSticker === 'string' && parsed.avatarSticker
        ? { avatarSticker: parsed.avatarSticker }
        : {}),
      sessionId: typeof parsed.sessionId === 'string' ? parsed.sessionId : parsed.handle,
      active: parsed.active,
      ts: parsed.ts,
    };
  } catch {
    return null;
  }
}

export function pruneCommentingMap(
  current: Record<string, CommentingPresenceUser[]>,
  nowMs = Date.now(),
  ttlMs = COMMENTING_TTL_MS
): Record<string, CommentingPresenceUser[]> {
  let changed = false;
  const next: Record<string, CommentingPresenceUser[]> = {};
  for (const [pinId, list] of Object.entries(current)) {
    const fresh = list.filter((u) => nowMs - u.updatedAt < ttlMs);
    if (fresh.length > 0) {
      next[pinId] = fresh;
    }
    if (fresh.length !== list.length || (list.length > 0 && fresh.length === 0)) {
      changed = true;
    }
  }
  return changed ? next : current;
}

export function reconcileCommentingMap(
  current: Record<string, CommentingPresenceUser[]>,
  event: CommentingProtocolEvent,
  options?: {
    selfSessionId?: string;
    nowMs?: number;
    ttlMs?: number;
  }
): Record<string, CommentingPresenceUser[]> {
  const nowMs = options?.nowMs ?? Date.now();
  const ttlMs = options?.ttlMs ?? COMMENTING_TTL_MS;
  if (options?.selfSessionId && event.sessionId === options.selfSessionId) {
    return current;
  }
  if (!event.pinId || !event.handle) return current;
  if (nowMs - event.ts > ttlMs) return current;

  const handleKey = event.handle.trim().toLowerCase();
  const existingList = (current[event.pinId] ?? []).filter(
    (u) => nowMs - u.updatedAt < ttlMs
  );
  const prevEntry = existingList.find((u) => u.handle.trim().toLowerCase() === handleKey);
  if (prevEntry && event.ts < prevEntry.updatedAt) {
    return current;
  }

  const withoutUser = existingList.filter(
    (u) => u.handle.trim().toLowerCase() !== handleKey
  );

  if (!event.active) {
    if (withoutUser.length === existingList.length && existingList.length === (current[event.pinId]?.length ?? 0)) {
      return current;
    }
    const next = { ...current };
    if (withoutUser.length > 0) {
      next[event.pinId] = withoutUser;
    } else {
      delete next[event.pinId];
    }
    return next;
  }

  const updatedEntry: CommentingPresenceUser = {
    pinId: event.pinId,
    handle: event.handle,
    name: event.name,
    avatarColor: event.avatarColor,
    avatarInitials: event.avatarInitials,
    ...(event.avatarImageUrl ? { avatarImageUrl: event.avatarImageUrl } : {}),
    ...(event.avatarSticker ? { avatarSticker: event.avatarSticker } : {}),
    sessionId: event.sessionId,
    updatedAt: event.ts,
  };

  return {
    ...current,
    [event.pinId]: [...withoutUser, updatedEntry],
  };
}

export function formatCommentingLabel(commenters: CommentingPresenceUser[]): string {
  if (commenters.length === 0) return '';
  if (commenters.length === 1) {
    const cleanHandle = commenters[0].handle.replace(/^@/, '').trim();
    if (cleanHandle.length > 0 && cleanHandle.length <= MAX_COMMENTING_USERNAME_LEN) {
      return `@${cleanHandle} is commenting..`;
    }
    return '1 person commenting..';
  }
  return `${commenters.length} people commenting..`;
}
