import type { MakerProfile, StoryBgPreset, StudioStory } from '../types/studio';
import { isAdminProtocolBody } from './adminSuite';
import { getRelationshipStatus } from './studioLogic';

export const STUDIO_STORIES_ROOM = 'studio-stories';
export const STORY_EVENT_PREFIX = '[[story:v1]]';
export const STORY_DELETE_PREFIX = '[[story-del:v1]]';
export const PROMPT_CONFIG_PREFIX = '[[prompt-config:v1]]';
export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

const LOCAL_STORIES_KEY = 'progress:stories:v1';
const LOCAL_DELETED_STORIES_KEY = 'progress:deleted-stories:v1';
const VIEWED_STORIES_PREFIX = 'progress:viewed-stories:v1:';
const GLOBAL_PROMPT_CONFIG_KEY = 'progress:global-prompt-config:v1';

export const STORY_BG_PRESETS: {
  id: StoryBgPreset;
  label: string;
  gradient: string;
}[] = [
  {
    id: 'sunset',
    label: 'Warm Coral',
    gradient: 'linear-gradient(155deg, #D9482B 0%, #E07A5F 52%, #F59E0B 100%)',
  },
  {
    id: 'cobalt',
    label: 'Cobalt Dusk',
    gradient: 'linear-gradient(155deg, #0F172A 0%, #1D4ED8 58%, #38BDF8 100%)',
  },
  {
    id: 'sage',
    label: 'Matcha Studio',
    gradient: 'linear-gradient(155deg, #163B22 0%, #2E6F40 55%, #529464 100%)',
  },
  {
    id: 'plum',
    label: 'Berry Neon',
    gradient: 'linear-gradient(155deg, #2B1325 0%, #7E22CE 52%, #EC4899 100%)',
  },
  {
    id: 'carbon',
    label: 'Carbon Ink',
    gradient: 'linear-gradient(155deg, #141517 0%, #25282E 60%, #3F444E 100%)',
  },
];

export function getStoryBgGradient(preset?: StoryBgPreset): string {
  return (
    STORY_BG_PRESETS.find((p) => p.id === preset)?.gradient ??
    STORY_BG_PRESETS[0].gradient
  );
}

function normalizeHandle(raw?: string | null): string {
  return (raw ?? '').trim().replace(/^@/, '').toLowerCase();
}

export function encodeStoryEvent(story: StudioStory): string {
  return `${STORY_EVENT_PREFIX}${JSON.stringify(story)}`;
}

export function encodeStoryDeleteEvent(storyId: string): string {
  return `${STORY_DELETE_PREFIX}${storyId}`;
}

export function isStoryProtocolBody(body?: string | null): boolean {
  if (!body) return false;
  return (
    body.startsWith(STORY_EVENT_PREFIX) ||
    body.startsWith(STORY_DELETE_PREFIX) ||
    body.startsWith(PROMPT_CONFIG_PREFIX) ||
    isAdminProtocolBody(body)
  );
}

export interface GlobalPromptConfig {
  showEvent?: boolean;
  showQAPrompt?: boolean;
  showPrompt2?: boolean;
  showPromptBanner?: boolean;
  dailyPrompt?: string | null;
  updatedAtMs: number;
}

export function encodePromptConfigEvent(config: GlobalPromptConfig): string {
  return `${PROMPT_CONFIG_PREFIX}${JSON.stringify(config)}`;
}

export function decodePromptConfigMessage(
  body?: string | null,
  fallbackCreatedAt?: string
): GlobalPromptConfig | null {
  if (!body || typeof body !== 'string' || !body.startsWith(PROMPT_CONFIG_PREFIX)) {
    return null;
  }
  const raw = body.slice(PROMPT_CONFIG_PREFIX.length).trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<GlobalPromptConfig>;
    if (!parsed || typeof parsed !== 'object') return null;
    const fallbackMs = fallbackCreatedAt ? Date.parse(fallbackCreatedAt) : NaN;
    const updatedAtMs =
      typeof parsed.updatedAtMs === 'number' && Number.isFinite(parsed.updatedAtMs)
        ? parsed.updatedAtMs
        : Number.isFinite(fallbackMs)
        ? fallbackMs
        : Date.now();
    return {
      ...(typeof parsed.showEvent === 'boolean'
        ? { showEvent: parsed.showEvent }
        : {}),
      ...(typeof parsed.showQAPrompt === 'boolean'
        ? { showQAPrompt: parsed.showQAPrompt }
        : {}),
      ...(typeof parsed.showPrompt2 === 'boolean'
        ? { showPrompt2: parsed.showPrompt2 }
        : {}),
      ...(typeof parsed.showPromptBanner === 'boolean'
        ? { showPromptBanner: parsed.showPromptBanner }
        : {}),
      ...(parsed.dailyPrompt !== undefined
        ? {
            dailyPrompt:
              typeof parsed.dailyPrompt === 'string' && parsed.dailyPrompt.trim()
                ? parsed.dailyPrompt.trim()
                : null,
          }
        : {}),
      updatedAtMs,
    };
  } catch {
    return null;
  }
}

export function loadGlobalPromptConfig(): GlobalPromptConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(GLOBAL_PROMPT_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GlobalPromptConfig;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveGlobalPromptConfig(config: GlobalPromptConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GLOBAL_PROMPT_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function reconcilePromptConfigMessages(
  current: GlobalPromptConfig | null,
  msgs: { body?: string | null; createdAt?: string }[]
): GlobalPromptConfig | null {
  let latest: GlobalPromptConfig | null = current;
  for (const m of msgs) {
    const decoded = decodePromptConfigMessage(m.body, m.createdAt);
    if (!decoded) continue;
    if (!latest || decoded.updatedAtMs >= latest.updatedAtMs) {
      latest = {
        ...latest,
        ...decoded,
        updatedAtMs: decoded.updatedAtMs,
      };
    }
  }
  return latest;
}

export function decodeStoryMessage(
  body?: string | null,
  fallbackAuthor?: string | null
):
  | { kind: 'story'; story: StudioStory }
  | { kind: 'delete'; storyId: string; authorHandle: string }
  | null {
  if (!body || typeof body !== 'string') return null;

  if (body.startsWith(STORY_DELETE_PREFIX)) {
    const storyId = body.slice(STORY_DELETE_PREFIX.length).trim();
    if (!storyId) return null;
    return {
      kind: 'delete',
      storyId,
      authorHandle: normalizeHandle(fallbackAuthor),
    };
  }

  if (!body.startsWith(STORY_EVENT_PREFIX)) return null;
  const rawJson = body.slice(STORY_EVENT_PREFIX.length).trim();
  if (!rawJson) return null;
  try {
    const parsed = JSON.parse(rawJson) as Partial<StudioStory>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.id !== 'string' || !parsed.id.trim()) return null;
    const authorHandle = (parsed.authorHandle || fallbackAuthor || '').trim();
    if (!authorHandle) return null;
    const hasContent = Boolean(
      (typeof parsed.imageUrl === 'string' && parsed.imageUrl.trim()) ||
        (typeof parsed.text === 'string' && parsed.text.trim()) ||
        (typeof parsed.stickerUrl === 'string' && parsed.stickerUrl.trim())
    );
    if (!hasContent) return null;

    const createdAtMs =
      typeof parsed.createdAtMs === 'number' && Number.isFinite(parsed.createdAtMs)
        ? parsed.createdAtMs
        : Date.now();
    const expiresAtMs =
      typeof parsed.expiresAtMs === 'number' && Number.isFinite(parsed.expiresAtMs)
        ? parsed.expiresAtMs
        : createdAtMs + STORY_TTL_MS;

    const validBg = STORY_BG_PRESETS.some((p) => p.id === parsed.bgPreset)
      ? (parsed.bgPreset as StoryBgPreset)
      : 'sunset';

    return {
      kind: 'story',
      story: {
        id: parsed.id,
        authorHandle,
        authorName: (parsed.authorName || authorHandle).trim(),
        ...(typeof parsed.authorId === 'string' ? { authorId: parsed.authorId } : {}),
        ...(typeof parsed.imageUrl === 'string' && parsed.imageUrl.trim()
          ? { imageUrl: parsed.imageUrl.trim() }
          : {}),
        ...(typeof parsed.text === 'string' && parsed.text.trim()
          ? { text: parsed.text.trim().slice(0, 260) }
          : {}),
        ...(typeof parsed.stickerUrl === 'string' && parsed.stickerUrl.trim()
          ? { stickerUrl: parsed.stickerUrl.trim() }
          : {}),
        bgPreset: validBg,
        createdAtMs,
        expiresAtMs,
      },
    };
  } catch {
    return null;
  }
}

export function pruneExpiredStories(
  stories: StudioStory[],
  nowMs = Date.now(),
  deletedIds?: Set<string>
): StudioStory[] {
  const seen = new Set<string>();
  const valid: StudioStory[] = [];
  for (const s of stories) {
    if (!s || !s.id || seen.has(s.id)) continue;
    if (deletedIds?.has(s.id)) continue;
    if (s.expiresAtMs <= nowMs) continue;
    seen.add(s.id);
    valid.push(s);
  }
  valid.sort((a, b) => a.createdAtMs - b.createdAtMs);
  return valid;
}

export function reconcileStoryMessages(
  existing: StudioStory[],
  deletedIds: Set<string>,
  messages: { body?: string | null; author?: string | null }[],
  nowMs = Date.now()
): { stories: StudioStory[]; deletedIds: Set<string> } {
  const nextDeleted = new Set(deletedIds);
  const byId = new Map<string, StudioStory>();
  for (const item of existing) {
    if (item && item.id) byId.set(item.id, item);
  }

  for (const msg of messages) {
    const decoded = decodeStoryMessage(msg.body, msg.author);
    if (!decoded) continue;
    if (decoded.kind === 'delete') {
      nextDeleted.add(decoded.storyId);
      byId.delete(decoded.storyId);
    } else if (!nextDeleted.has(decoded.story.id)) {
      byId.set(decoded.story.id, decoded.story);
    }
  }

  return {
    stories: pruneExpiredStories(Array.from(byId.values()), nowMs, nextDeleted),
    deletedIds: nextDeleted,
  };
}

export function loadLocalStories(nowMs = Date.now()): StudioStory[] {
  if (typeof window === 'undefined') return [];
  try {
    const deletedRaw = window.localStorage.getItem(LOCAL_DELETED_STORIES_KEY);
    const deletedArr = deletedRaw ? JSON.parse(deletedRaw) : [];
    const deleted = new Set<string>(
      Array.isArray(deletedArr) ? deletedArr.filter((x): x is string => typeof x === 'string') : []
    );

    const raw = window.localStorage.getItem(LOCAL_STORIES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return pruneExpiredStories(parsed as StudioStory[], nowMs, deleted);
  } catch {
    return [];
  }
}

export function loadDeletedStoryIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(LOCAL_DELETED_STORIES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is string => typeof x === 'string').slice(-200));
  } catch {
    return new Set();
  }
}

export function saveLocalStories(stories: StudioStory[], deletedIds?: Set<string>) {
  if (typeof window === 'undefined') return;
  try {
    const active = pruneExpiredStories(stories, Date.now(), deletedIds);
    window.localStorage.setItem(LOCAL_STORIES_KEY, JSON.stringify(active));
    if (deletedIds) {
      window.localStorage.setItem(
        LOCAL_DELETED_STORIES_KEY,
        JSON.stringify(Array.from(deletedIds).slice(-200))
      );
    }
  } catch {
    // Ignore localStorage quota issues
  }
}

export function loadViewedStoryIds(viewerHandle?: string | null): Record<string, number> {
  if (typeof window === 'undefined') return {};
  const key = `${VIEWED_STORIES_PREFIX}${normalizeHandle(viewerHandle) || 'anon'}`;
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object') return {};
    const now = Date.now();
    const cleaned: Record<string, number> = {};
    for (const [id, ts] of Object.entries(parsed)) {
      if (typeof ts === 'number' && now - ts < STORY_TTL_MS * 2) {
        cleaned[id] = ts;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

export function saveViewedStoryIds(
  viewedMap: Record<string, number>,
  viewerHandle?: string | null
) {
  if (typeof window === 'undefined') return;
  const key = `${VIEWED_STORIES_PREFIX}${normalizeHandle(viewerHandle) || 'anon'}`;
  try {
    window.localStorage.setItem(key, JSON.stringify(viewedMap));
  } catch {
    // Ignore storage errors
  }
}

export function groupStoriesByAuthor(
  stories: StudioStory[],
  nowMs = Date.now()
): Map<string, StudioStory[]> {
  const map = new Map<string, StudioStory[]>();
  const active = pruneExpiredStories(stories, nowMs);
  for (const story of active) {
    const key = normalizeHandle(story.authorHandle);
    if (!key) continue;
    const bucket = map.get(key);
    if (bucket) {
      bucket.push(story);
    } else {
      map.set(key, [story]);
    }
  }
  return map;
}

export function hasUnviewedStories(
  authorStories: StudioStory[] | undefined,
  viewedIds: Record<string, number>
): boolean {
  if (!authorStories || authorStories.length === 0) return false;
  return authorStories.some((s) => !(s.id in viewedIds));
}

export function buildFriendsStripOrder(
  makers: MakerProfile[],
  currentUser: MakerProfile | null | undefined,
  storiesByHandle: Map<string, StudioStory[]>,
  viewedIds: Record<string, number>
): MakerProfile[] {
  if (!currentUser) return [];
  const friends = makers.filter(
    (m) => getRelationshipStatus(currentUser, m) === 'friends'
  );

  const scoreMaker = (m: MakerProfile): number => {
    const handleKey = normalizeHandle(m.handle);
    const stories = storiesByHandle.get(handleKey);
    const hasStories = Boolean(stories && stories.length > 0);
    const unviewed = hasUnviewedStories(stories, viewedIds);
    let score = 0;
    if (unviewed) score += 1000;
    else if (hasStories) score += 350;
    if (m.listeningActivity?.isPlaying) score += 280;
    else if (m.watchActivity?.partyCode) score += 240;
    else if (m.callActivity?.callId) score += 200;
    else if (
      m.robloxActivity &&
      (m.robloxActivity.state === 'in_game' || m.robloxActivity.state === 'in_studio')
    ) {
      score += 160;
    }
    if (m.online) score += 100;
    return score;
  };

  return [...friends].sort((a, b) => {
    const diff = scoreMaker(b) - scoreMaker(a);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name);
  });
}

export function formatFriendPresenceSubtitle(
  maker: MakerProfile
): {
  text: string;
  tone: 'spotify' | 'online' | 'accent' | 'muted';
  activityKind?: 'spotify' | 'watch' | 'call' | 'roblox';
} {
  const isListening = Boolean(
    maker.listeningActivity?.isPlaying && maker.listeningActivity.trackName
  );
  const isWatching = !isListening && Boolean(maker.watchActivity?.partyCode);
  const isInCall = !isListening && !isWatching && Boolean(maker.callActivity?.callId);
  const isRoblox =
    !isListening &&
    !isWatching &&
    !isInCall &&
    Boolean(
      maker.robloxActivity &&
        (maker.robloxActivity.state === 'in_game' ||
          maker.robloxActivity.state === 'in_studio')
    );

  const topActivityKind: 'spotify' | 'watch' | 'call' | 'roblox' | undefined = isListening
    ? 'spotify'
    : isWatching
    ? 'watch'
    : isInCall
    ? 'call'
    : isRoblox
    ? 'roblox'
    : undefined;

  const customMoodText = maker.online ? (maker.customMood?.text ?? '').trim() : '';
  const rawStatus = (maker.statusText ?? '').trim();
  const statusLower = rawStatus.toLowerCase();
  const isGenericStatus =
    !rawStatus ||
    statusLower === 'offline' ||
    statusLower === 'online' ||
    statusLower === 'active now' ||
    statusLower === 'idle' ||
    statusLower === 'away';
  const customStatusText = customMoodText || (maker.online && !isGenericStatus ? rawStatus : '');

  if (customStatusText) {
    return {
      text: customStatusText,
      tone:
        topActivityKind === 'spotify'
          ? 'spotify'
          : topActivityKind === 'watch'
          ? 'accent'
          : topActivityKind
          ? 'online'
          : 'muted',
      activityKind: topActivityKind,
    };
  }

  if (isListening && maker.listeningActivity) {
    return {
      text: maker.listeningActivity.trackName,
      tone: 'spotify',
      activityKind: 'spotify',
    };
  }
  if (isWatching && maker.watchActivity) {
    return {
      text: maker.watchActivity.mediaTitle || maker.watchActivity.partyTitle || 'Watching',
      tone: 'accent',
      activityKind: 'watch',
    };
  }
  if (isInCall && maker.callActivity) {
    return {
      text: `In ${maker.callActivity.label}`,
      tone: 'online',
      activityKind: 'call',
    };
  }
  if (isRoblox && maker.robloxActivity) {
    return {
      text:
        maker.robloxActivity.gameName ||
        (maker.robloxActivity.state === 'in_studio' ? 'Roblox Studio' : 'Playing'),
      tone: 'online',
      activityKind: 'roblox',
    };
  }
  if (maker.online) {
    return {
      text: maker.presenceState === 'idle' ? 'Idle' : `@${maker.handle}`,
      tone: maker.presenceState === 'idle' ? 'muted' : 'online',
    };
  }
  return { text: `@${maker.handle}`, tone: 'muted' };
}
