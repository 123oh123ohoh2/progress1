import type { MakerProfile, ProgressPin } from '../types/studio';

const PUBLIC_WORKSPACE_CACHE_KEY = 'progress:public-workspace-cache:v1';
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes stale-while-revalidate window

export interface CachedPublicWorkspace {
  savedAtMs: number;
  pins: ProgressPin[];
  makers: MakerProfile[];
  dailyPrompt: string | null;
}

export function loadPublicWorkspaceCache(): CachedPublicWorkspace | null {
  try {
    const raw = window.localStorage.getItem(PUBLIC_WORKSPACE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedPublicWorkspace>;
    if (
      !parsed ||
      typeof parsed.savedAtMs !== 'number' ||
      !Array.isArray(parsed.pins) ||
      !Array.isArray(parsed.makers)
    ) {
      return null;
    }
    if (Date.now() - parsed.savedAtMs > CACHE_TTL_MS) {
      return null;
    }
    return {
      savedAtMs: parsed.savedAtMs,
      pins: parsed.pins,
      makers: parsed.makers,
      dailyPrompt: typeof parsed.dailyPrompt === 'string' ? parsed.dailyPrompt : null,
    };
  } catch {
    return null;
  }
}

export function savePublicWorkspaceCache(payload: {
  pins: ProgressPin[];
  makers: MakerProfile[];
  dailyPrompt: string | null;
}): void {
  try {
    // Keep cache compact to stay well within localStorage quota
    const compactPins = payload.pins.slice(0, 60).map((pin) => ({
      ...pin,
      bodyBlocks: undefined,
    }));
    const compactMakers = payload.makers.slice(0, 120).map((m) => ({
      ...m,
      online: false,
      presenceState: 'offline' as const,
      watchActivity: undefined,
      callActivity: undefined,
    }));
    const entry: CachedPublicWorkspace = {
      savedAtMs: Date.now(),
      pins: compactPins,
      makers: compactMakers,
      dailyPrompt: payload.dailyPrompt,
    };
    window.localStorage.setItem(PUBLIC_WORKSPACE_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors
  }
}
