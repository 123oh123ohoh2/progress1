import { STUDIO_STICKERS } from '../data/stickers';
import type { CustomMoodStatus } from '../types/studio';

export const MOOD_STATUS_STORAGE_KEY = 'progress_mood_statuses_v1';
const MOOD_CHANNEL_NAME = 'progress:mood-status:v1';
const MOOD_EVENT_NAME = 'progress:mood-status-changed';
export const MAX_MOOD_TEXT_LENGTH = 48;

export interface MoodPreset {
  id: string;
  text: string;
  stickerId: string;
  stickerUrl: string;
}

export type MoodDurationId = '1h' | '4h' | 'today' | 'forever';

export const MOOD_DURATION_OPTIONS: { id: MoodDurationId; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: '4h', label: '4 hours' },
  { id: '1h', label: '1 hour' },
  { id: 'forever', label: "Don't clear" },
];

export function computeMoodExpiresAt(
  duration: MoodDurationId,
  now = Date.now()
): number | null {
  if (duration === 'forever') return null;
  if (duration === '1h') return now + 60 * 60 * 1000;
  if (duration === '4h') return now + 4 * 60 * 60 * 1000;
  const endOfDay = new Date(now);
  endOfDay.setHours(23, 59, 59, 999);
  return endOfDay.getTime();
}

export function formatMoodExpiryRemaining(
  expiresAt?: number | null,
  now = Date.now()
): string | null {
  if (!expiresAt || expiresAt <= now) return null;
  const mins = Math.ceil((expiresAt - now) / 60000);
  if (mins < 60) return `clears in ${mins}m`;
  const hrs = Math.round(mins / 60);
  return `clears in ${hrs}h`;
}

function resolveStickerUrl(id: string): string {
  return STUDIO_STICKERS.find((s) => s.id === id)?.url ?? STUDIO_STICKERS[0].url;
}

export const MOOD_PRESETS: MoodPreset[] = [
  { id: 'focus', text: 'Deep focus', stickerId: 'dexterity', stickerUrl: resolveStickerUrl('dexterity') },
  { id: 'night', text: 'Late night build', stickerId: 'dark', stickerUrl: resolveStickerUrl('dark') },
  { id: 'coffee', text: 'Coffee break', stickerId: 'starbucks', stickerUrl: resolveStickerUrl('starbucks') },
  { id: 'gaming', text: 'Gaming', stickerId: 'banana', stickerUrl: resolveStickerUrl('banana') },
  { id: 'chill', text: 'Couch chill', stickerId: 'asleep_couch', stickerUrl: resolveStickerUrl('asleep_couch') },
  { id: 'shipping', text: 'Shipping WIP', stickerId: 'construction', stickerUrl: resolveStickerUrl('construction') },
  { id: 'vibing', text: 'Vibing', stickerId: 'charles', stickerUrl: resolveStickerUrl('charles') },
  { id: 'rest', text: 'Taking a breather', stickerId: 'turtle_lazy', stickerUrl: resolveStickerUrl('turtle_lazy') },
];

export type MoodStatusMap = Record<string, CustomMoodStatus>;

export function loadMoodStatuses(now = Date.now()): MoodStatusMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(MOOD_STATUS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: MoodStatusMap = {};
    let pruned = false;
    for (const [handle, val] of Object.entries(parsed)) {
      if (!val || typeof val !== 'object') continue;
      const obj = val as Partial<CustomMoodStatus>;
      const expiresAt =
        typeof obj.expiresAt === 'number' ? obj.expiresAt : null;
      if (expiresAt && expiresAt <= now) {
        pruned = true;
        continue;
      }
      const cleanText = typeof obj.text === 'string' ? obj.text.trim().slice(0, MAX_MOOD_TEXT_LENGTH) : '';
      const cleanSticker = typeof obj.stickerUrl === 'string' && obj.stickerUrl.startsWith('/') ? obj.stickerUrl : undefined;
      if (!cleanText && !cleanSticker) continue;
      out[handle.toLowerCase()] = {
        text: cleanText,
        stickerUrl: cleanSticker,
        updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : now,
        expiresAt,
      };
    }
    if (pruned) {
      window.localStorage.setItem(MOOD_STATUS_STORAGE_KEY, JSON.stringify(out));
    }
    return out;
  } catch {
    return {};
  }
}

function broadcastMoodChange(map: MoodStatusMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(MOOD_EVENT_NAME, { detail: map }));
  } catch {
    // ignore
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(MOOD_CHANNEL_NAME);
      ch.postMessage({ type: 'mood_sync', map });
      ch.close();
    }
  } catch {
    // ignore
  }
}

export function saveMoodStatus(
  handle: string,
  mood: { text: string; stickerUrl?: string; expiresAt?: number | null } | null
): MoodStatusMap {
  const key = handle.trim().toLowerCase();
  const current = loadMoodStatuses();
  if (!key) return current;

  const cleanText = mood?.text?.trim().slice(0, MAX_MOOD_TEXT_LENGTH) ?? '';
  const cleanSticker = mood?.stickerUrl?.trim() || undefined;

  const next: MoodStatusMap = { ...current };
  if (!mood || (!cleanText && !cleanSticker)) {
    delete next[key];
  } else {
    next[key] = {
      text: cleanText,
      stickerUrl: cleanSticker,
      updatedAt: Date.now(),
      expiresAt: mood.expiresAt ?? null,
    };
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MOOD_STATUS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }
  broadcastMoodChange(next);
  return next;
}

export function subscribeMoodStatuses(onChange: (map: MoodStatusMap) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleCustom = (ev: Event) => {
    const detail = (ev as CustomEvent<MoodStatusMap>).detail;
    onChange(detail || loadMoodStatuses());
  };

  const handleStorage = (ev: StorageEvent) => {
    if (ev.key === MOOD_STATUS_STORAGE_KEY) {
      onChange(loadMoodStatuses());
    }
  };

  let bc: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(MOOD_CHANNEL_NAME);
      bc.onmessage = (ev) => {
        if (ev.data?.type === 'mood_sync' && ev.data?.map) {
          onChange(ev.data.map as MoodStatusMap);
        }
      };
    }
  } catch {
    bc = null;
  }

  window.addEventListener(MOOD_EVENT_NAME, handleCustom);
  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener(MOOD_EVENT_NAME, handleCustom);
    window.removeEventListener('storage', handleStorage);
    bc?.close();
  };
}
