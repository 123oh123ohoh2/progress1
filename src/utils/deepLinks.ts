import type { StudioView } from '../types/studio';
import { normalizeRoomCode } from './watchParty';

export interface ParsedStudioRoute {
  view: StudioView;
  pinId?: string;
  profileHandle?: string;
  channelId?: string;
  dmHandle?: string;
  watchCode?: string;
  spotifyStatus?: 'connected' | 'error';
  profileTab?: 'profile' | 'stats' | 'settings';
  profileSettingsTab?: 'profile' | 'integrations' | 'appearance' | 'account';
  shouldReplaceCleanUrl?: boolean;
}

export function parseLocationRoute(
  pathname: string,
  search: string
): ParsedStudioRoute {
  const params = new URLSearchParams(search);
  const spotifyParam = params.get('spotify');
  const tabParam = params.get('tab');
  const usernameParam = params.get('username') || params.get('id');
  const watchParam = params.get('watch');

  if (watchParam) {
    const normalized = normalizeRoomCode(watchParam);
    if (normalized) {
      return {
        view: 'watch',
        watchCode: normalized,
        shouldReplaceCleanUrl: true,
      };
    }
  }

  if (spotifyParam === 'connected' || spotifyParam === 'error') {
    return {
      view: 'profile',
      profileTab: 'settings',
      profileSettingsTab: 'integrations',
      spotifyStatus: spotifyParam,
      shouldReplaceCleanUrl: true,
    };
  }

  if (tabParam === 'settings') {
    return {
      view: 'profile',
      profileTab: 'settings',
      shouldReplaceCleanUrl: true,
    };
  }

  if (tabParam === 'stats') {
    return {
      view: 'profile',
      profileTab: 'stats',
      shouldReplaceCleanUrl: true,
    };
  }

  if (pathname.endsWith('profile.html')) {
    return {
      view: 'profile',
      profileTab: 'profile',
      shouldReplaceCleanUrl: true,
    };
  }

  if (pathname.endsWith('user.html') && usernameParam) {
    return {
      view: 'public-profile',
      profileHandle: usernameParam.replace(/^@/, ''),
      shouldReplaceCleanUrl: true,
    };
  }

  const trimmed = pathname.replace(/\/+$/, '') || '/';
  if (trimmed === '/' || trimmed === '/explore') {
    return { view: 'explore' };
  }

  if (trimmed === '/boards') {
    return { view: 'boards' };
  }

  if (trimmed === '/notifications') {
    return { view: 'notifications' };
  }

  if (trimmed === '/profile') {
    return { view: 'profile' };
  }

  if (trimmed === '/admin') {
    return { view: 'admin' };
  }

  if (trimmed === '/watch' || trimmed.startsWith('/watch/')) {
    const codeRaw = trimmed.slice('/watch'.length).replace(/^\/+/, '');
    const normalized = codeRaw ? normalizeRoomCode(codeRaw) : undefined;
    return {
      view: 'watch',
      ...(normalized ? { watchCode: normalized } : {}),
    };
  }

  if (trimmed === '/channels' || trimmed.startsWith('/channels/')) {
    const channelRaw = decodeURIComponent(
      trimmed.slice('/channels'.length).replace(/^\/+/, '')
    );
    return {
      view: 'channels',
      ...(channelRaw ? { channelId: channelRaw } : {}),
    };
  }

  if (trimmed === '/dms' || trimmed.startsWith('/dms/')) {
    const handleRaw = decodeURIComponent(
      trimmed.slice('/dms'.length).replace(/^\/+/, '').replace(/^@/, '')
    );
    return {
      view: 'dms',
      ...(handleRaw ? { dmHandle: handleRaw } : {}),
    };
  }

  if (trimmed.startsWith('/pin/')) {
    const pinId = decodeURIComponent(trimmed.slice('/pin/'.length));
    if (pinId) {
      return { view: 'explore', pinId };
    }
  }

  if (trimmed.startsWith('/@') && trimmed.length > 2) {
    const handle = decodeURIComponent(trimmed.slice(2));
    if (handle) {
      return { view: 'public-profile', profileHandle: handle };
    }
  }

  return { view: 'explore' };
}

export function buildRouteUrl(state: {
  view: StudioView;
  pinId?: string | null;
  profileHandle?: string | null;
  channelId?: string | null;
  dmHandle?: string | null;
  watchCode?: string | null;
}): string {
  if (state.pinId) {
    return `/pin/${encodeURIComponent(state.pinId)}`;
  }

  switch (state.view) {
    case 'explore':
      return '/';
    case 'boards':
      return '/boards';
    case 'notifications':
      return '/notifications';
    case 'profile':
      return '/profile';
    case 'admin':
      return '/admin';
    case 'watch':
      return state.watchCode
        ? `/watch/${encodeURIComponent(state.watchCode)}`
        : '/watch';
    case 'channels':
      return state.channelId
        ? `/channels/${encodeURIComponent(state.channelId)}`
        : '/channels';
    case 'dms':
      return state.dmHandle
        ? `/dms/${encodeURIComponent(state.dmHandle.replace(/^@/, ''))}`
        : '/dms';
    case 'public-profile':
      return state.profileHandle
        ? `/@${encodeURIComponent(state.profileHandle.replace(/^@/, ''))}`
        : '/';
    default:
      return '/';
  }
}
