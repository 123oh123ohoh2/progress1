import type {
  BackendChatMessage,
  BackendChatRoom,
  BackendComment,
  BackendConversation,
  BackendNotification,
  BackendPost,
  BackendUser,
} from '../utils/backendAdapter';
import type {
  ChatGameData,
  ChatReplyRef,
  ChatSongData,
  SpotifySearchTrack,
} from '../types/studio';

const BACKEND_RENDER_URL = 'https://progress-351h.onrender.com';
const AUTH_TOKEN_KEY = 'progress:authToken';
const USERNAME_KEY = 'progress:currentUsername';
const SESSION_COOKIE_TOKEN = 'progress_session_token';
const SESSION_COOKIE_USER = 'progress_session_user';
const COOKIE_DAYS = 90;

export const WS_BASE = BACKEND_RENDER_URL.replace(/^http/, 'ws');

const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function validateSignupFields(
  username: string,
  name: string,
  password: string
): string | null {
  const cleanUser = normalizeUsername(username);
  const cleanName = name.trim();
  if (!cleanUser || !cleanName || !password) {
    return 'Fill in every field to continue.';
  }
  if (!USERNAME_RE.test(cleanUser)) {
    return 'Username must be 3-20 characters (lowercase letters, numbers, underscores, or periods).';
  }
  if (cleanName.length < 2 || cleanName.length > 50) {
    return 'Display name must be 2-50 characters.';
  }
  if (password.trim() !== password || password.length < 8 || password.length > 128) {
    return 'Password must be 8-128 characters with no leading or trailing spaces.';
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  return null;
}

function setCookie(name: string, value: string, days: number) {
  try {
    const expires = new Date(Date.now() + days * 864e5).toUTCString();
    const secure =
      typeof window !== 'undefined' && window.location.protocol === 'https:'
        ? '; Secure'
        : '';
    document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax${secure}`;
  } catch {
    // Ignore cookie write errors
  }
}

function getCookie(name: string): string | null {
  try {
    const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

function deleteCookie(name: string) {
  try {
    const secure =
      typeof window !== 'undefined' && window.location.protocol === 'https:'
        ? '; Secure'
        : '';
    document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax${secure}`;
  } catch {
    // Ignore cookie delete errors
  }
}

export function getAuthToken(): string | null {
  try {
    const stored = window.localStorage.getItem(AUTH_TOKEN_KEY);
    if (stored) return stored;
  } catch {
    // Fallback to cookie
  }
  const cookieToken = getCookie(SESSION_COOKIE_TOKEN);
  if (cookieToken) {
    try {
      window.localStorage.setItem(AUTH_TOKEN_KEY, cookieToken);
    } catch {
      // Ignore storage error
    }
    return cookieToken;
  }
  return null;
}

export function setAuthToken(token: string | null, username?: string | null) {
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token);
      setCookie(SESSION_COOKIE_TOKEN, token, COOKIE_DAYS);
      if (username) {
        window.localStorage.setItem(USERNAME_KEY, username);
        setCookie(SESSION_COOKIE_USER, username, COOKIE_DAYS);
      }
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
      window.localStorage.removeItem(USERNAME_KEY);
      deleteCookie(SESSION_COOKIE_TOKEN);
      deleteCookie(SESSION_COOKIE_USER);
    }
  } catch {
    if (!token) {
      deleteCookie(SESSION_COOKIE_TOKEN);
      deleteCookie(SESSION_COOKIE_USER);
    }
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 25000
): Promise<{ ok: boolean; status: number; data: T | null; error: string | null }> {
  const url = path.startsWith('/api/') ? path : `/api/${path.replace(/^\/+/, '')}`;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const token = getAuthToken();
    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string> | undefined),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    if (res.status === 401 && path !== '/api/login' && path !== '/api/signup') {
      setAuthToken(null);
      return { ok: false, status: 401, data: null, error: 'Session expired' };
    }

    let body: unknown = null;
    if (res.status !== 204) {
      try {
        body = await res.json();
      } catch {
        body = null;
      }
    }

    if (!res.ok) {
      const errMsg =
        body && typeof body === 'object' && 'error' in body
          ? String((body as { error?: unknown }).error ?? '')
          : null;
      return { ok: false, status: res.status, data: body as T | null, error: errMsg || null };
    }

    return { ok: true, status: res.status, data: body as T, error: null };
  } catch {
    window.clearTimeout(timer);
    return { ok: false, status: 0, data: null, error: null };
  }
}

export async function loginAccount(
  username: string,
  password: string
): Promise<{ ok: true; user: BackendUser; token: string } | { ok: false; error: string }> {
  const cleanUser = normalizeUsername(username);
  if (!cleanUser || !password) {
    return { ok: false, error: 'Enter your username and password.' };
  }

  const headers = { 'Content-Type': 'application/json' };
  const body = JSON.stringify({ username: cleanUser, password });

  let res = await apiRequest<BackendUser & { token?: string }>(
    '/api/login',
    { method: 'POST', headers, body },
    9000
  );
  if (res.status === 0) {
    res = await apiRequest<BackendUser & { token?: string }>(
      '/api/login',
      { method: 'POST', headers, body },
      25000
    );
  }

  if (res.ok && res.data && typeof res.data.token === 'string') {
    const { token, ...user } = res.data;
    setAuthToken(token, user.username);
    return { ok: true, user, token };
  }
  if (res.status === 0) {
    return {
      ok: false,
      error: "Couldn't reach the server (it may still be waking up). Try again in a moment.",
    };
  }
  return {
    ok: false,
    error: res.error || "That username and password don't match.",
  };
}

export async function signupAccount(
  username: string,
  name: string,
  password: string
): Promise<{ ok: true; user: BackendUser; token: string } | { ok: false; error: string }> {
  const validationError = validateSignupFields(username, name, password);
  if (validationError) return { ok: false, error: validationError };

  const cleanUser = normalizeUsername(username);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const headers = { 'Content-Type': 'application/json' };
  const body = JSON.stringify({
    username: cleanUser,
    name: name.trim(),
    password,
    timezone,
  });

  let res = await apiRequest<BackendUser & { token?: string }>(
    '/api/signup',
    { method: 'POST', headers, body },
    9000
  );
  if (res.status === 0) {
    res = await apiRequest<BackendUser & { token?: string }>(
      '/api/signup',
      { method: 'POST', headers, body },
      25000
    );
  }

  if (res.ok && res.data && typeof res.data.token === 'string') {
    const { token, ...user } = res.data;
    setAuthToken(token, user.username);
    return { ok: true, user, token };
  }
  if (res.status === 0) {
    return {
      ok: false,
      error: "Couldn't reach the server (it may still be waking up). Try again in a moment.",
    };
  }
  return {
    ok: false,
    error: res.error || 'Could not create account.',
  };
}

export async function fetchMe(): Promise<BackendUser | null> {
  const res = await apiRequest<BackendUser>('/api/me');
  return res.ok ? res.data : null;
}

export async function fetchLiveWorkspace(currentUsername: string) {
  const [
    postsRes,
    usersRes,
    onlineRes,
    roomsRes,
    convsRes,
    notifsRes,
    bookmarksRes,
    promptRes,
  ] = await Promise.all([
    apiRequest<BackendPost[]>('/api/posts'),
    apiRequest<BackendUser[]>('/api/users'),
    apiRequest<{
      statuses?: Record<string, string>;
      lastActive?: Record<string, string | number>;
      last_active?: Record<string, string | number>;
      lastSeen?: Record<string, string | number>;
      last_seen?: Record<string, string | number>;
    }>('/api/online-users'),
    apiRequest<BackendChatRoom[]>('/api/chat/rooms'),
    apiRequest<BackendConversation[]>('/api/chat/conversations'),
    apiRequest<BackendNotification[]>(
      `/api/notifications?recipient=${encodeURIComponent(currentUsername)}`
    ),
    apiRequest<BackendPost[]>('/api/bookmarks'),
    apiRequest<{ prompt?: string; expiresAt?: string }>('/api/daily-prompt'),
  ]);

  const onlineData = onlineRes.ok ? onlineRes.data : null;
  const lastActiveMap: Record<string, string | number> = {
    ...(onlineData?.last_seen ?? {}),
    ...(onlineData?.lastSeen ?? {}),
    ...(onlineData?.last_active ?? {}),
    ...(onlineData?.lastActive ?? {}),
  };

  return {
    posts: postsRes.ok && Array.isArray(postsRes.data) ? postsRes.data : null,
    users: usersRes.ok && Array.isArray(usersRes.data) ? usersRes.data : null,
    statuses: onlineData?.statuses ? onlineData.statuses : {},
    lastActiveMap,
    rooms: roomsRes.ok && Array.isArray(roomsRes.data) ? roomsRes.data : null,
    conversations: convsRes.ok && Array.isArray(convsRes.data) ? convsRes.data : [],
    notifications:
      notifsRes.ok && Array.isArray(notifsRes.data) ? notifsRes.data : [],
    bookmarks:
      bookmarksRes.ok && Array.isArray(bookmarksRes.data) ? bookmarksRes.data : [],
    dailyPrompt: promptRes.ok && promptRes.data?.prompt ? promptRes.data.prompt : null,
  };
}

export async function fetchPublicWorkspace() {
  const [postsRes, usersRes, onlineRes, promptRes] = await Promise.all([
    apiRequest<BackendPost[]>('/api/posts'),
    apiRequest<BackendUser[]>('/api/users'),
    apiRequest<{
      statuses?: Record<string, string>;
      lastActive?: Record<string, string | number>;
      last_active?: Record<string, string | number>;
      lastSeen?: Record<string, string | number>;
      last_seen?: Record<string, string | number>;
    }>('/api/online-users'),
    apiRequest<{ prompt?: string; expiresAt?: string }>('/api/daily-prompt'),
  ]);

  const onlineData = onlineRes.ok ? onlineRes.data : null;
  const lastActiveMap: Record<string, string | number> = {
    ...(onlineData?.last_seen ?? {}),
    ...(onlineData?.lastSeen ?? {}),
    ...(onlineData?.last_active ?? {}),
    ...(onlineData?.lastActive ?? {}),
  };

  return {
    posts: postsRes.ok && Array.isArray(postsRes.data) ? postsRes.data : null,
    users: usersRes.ok && Array.isArray(usersRes.data) ? usersRes.data : null,
    statuses: onlineData?.statuses ? onlineData.statuses : {},
    lastActiveMap,
    dailyPrompt: promptRes.ok && promptRes.data?.prompt ? promptRes.data.prompt : null,
  };
}

export async function fetchPostDetail(postId: string): Promise<BackendPost | null> {
  const res = await apiRequest<BackendPost>(`/api/posts/${encodeURIComponent(postId)}`);
  return res.ok ? res.data : null;
}

export async function fetchPostComments(postId: string): Promise<BackendComment[]> {
  const res = await apiRequest<BackendComment[]>(
    `/api/posts/${encodeURIComponent(postId)}/comments`
  );
  return res.ok && Array.isArray(res.data) ? res.data : [];
}

export async function createLivePost(payload: {
  author: string;
  title: string;
  content: string;
  cover?: string | null;
  excerpt?: string;
  category?: string | null;
}): Promise<{ ok: true; post: BackendPost } | { ok: false; error: string }> {
  const res = await apiRequest<BackendPost>('/api/posts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (res.ok && res.data) {
    return { ok: true, post: res.data };
  }
  if (res.status === 429) {
    return { ok: false, error: 'Daily post limit reached on Progress. Try again tomorrow!' };
  }
  return { ok: false, error: res.error || 'Could not publish post right now.' };
}

export async function uploadImageDataUrl(dataUrl: string): Promise<string | null> {
  const res = await apiRequest<{ url?: string }>('/api/upload-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: dataUrl }),
  });
  return res.ok && res.data?.url ? res.data.url : null;
}

export async function deleteLivePost(postId: string): Promise<boolean> {
  const res = await apiRequest(`/api/posts/${encodeURIComponent(postId)}`, {
    method: 'DELETE',
  });
  return res.ok;
}

export async function toggleLikeLivePost(postId: string, username: string) {
  return apiRequest(`/api/posts/${encodeURIComponent(postId)}/like`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username }),
  });
}

export async function toggleBookmarkLivePost(postId: string) {
  return apiRequest<{ bookmarked?: boolean }>(
    `/api/bookmarks/${encodeURIComponent(postId)}`,
    { method: 'POST' }
  );
}

export async function createLiveComment(
  postId: string,
  author: string,
  body: string,
  image: string | null = null
) {
  return apiRequest<BackendComment>(
    `/api/posts/${encodeURIComponent(postId)}/comments`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ author, body, image }),
    }
  );
}

export async function toggleFollowLiveUser(
  targetUserId: string,
  followerId: string,
  currentlyFollowing: boolean
) {
  const action = currentlyFollowing ? 'unfollow' : 'follow';
  return apiRequest(`/api/users/${encodeURIComponent(targetUserId)}/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ followerId }),
  });
}

export async function updateLiveProfile(
  userId: string,
  fields: Record<string, unknown>
) {
  return apiRequest<BackendUser>(`/api/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fields),
  });
}

export async function fetchConversations(): Promise<BackendConversation[]> {
  const res = await apiRequest<BackendConversation[]>('/api/chat/conversations');
  return res.ok && Array.isArray(res.data) ? res.data : [];
}

export async function fetchRoomMessages(
  room: string,
  limit = 50
): Promise<BackendChatMessage[]> {
  const res = await apiRequest<BackendChatMessage[]>(
    `/api/chat/messages?room=${encodeURIComponent(room)}&limit=${limit}`
  );
  return res.ok && Array.isArray(res.data) ? res.data : [];
}

export async function sendChatMessageRest(payload: {
  room: string;
  author: string;
  body: string;
  image?: string | null;
  replyTo?: ChatReplyRef | null;
  msgType?: 'song' | 'game';
  songData?: ChatSongData;
  gameData?: ChatGameData;
}) {
  return apiRequest<BackendChatMessage>('/api/chat/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'send',
      replyTo: null,
      ...payload,
    }),
  });
}

export async function reactChatMessage(messageId: string, emoji: string) {
  return apiRequest(`/api/chat/messages/${encodeURIComponent(messageId)}/react`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ emoji }),
  });
}

export async function markRoomRead(room: string, username?: string) {
  return apiRequest('/api/chat/mark-read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(username ? { room, username } : { room }),
  });
}

export async function markAllNotificationsSeen(recipient: string) {
  return apiRequest('/api/notifications/mark-seen', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ recipient }),
  });
}

export function createChatWebSocket(room: string, token: string): WebSocket {
  return new WebSocket(
    `${WS_BASE}/ws/chat?token=${encodeURIComponent(token)}&room=${encodeURIComponent(room)}`
  );
}

export interface BackendUserStats {
  totalPosts: number;
  totalWords: number;
  totalLikes: number;
  followers: number;
  longestStreak: number;
  postsByDay: Record<string, number>;
  topPost?: { id: string; title?: string; likes: number } | null;
}

export async function fetchUserStats(username: string): Promise<BackendUserStats | null> {
  const res = await apiRequest<BackendUserStats>(
    `/api/users/${encodeURIComponent(username)}/stats`
  );
  return res.ok ? res.data : null;
}

export async function fetchUserByIdOrUsername(
  idOrUsername: string,
  backendId?: string
): Promise<BackendUser | null> {
  if (backendId) {
    const res = await apiRequest<BackendUser>(`/api/users/${encodeURIComponent(backendId)}`);
    if (res.ok && res.data) return res.data;
  }
  const byQuery = await apiRequest<BackendUser | BackendUser[]>(
    `/api/users?username=${encodeURIComponent(idOrUsername)}`
  );
  if (byQuery.ok && byQuery.data) {
    return Array.isArray(byQuery.data) ? byQuery.data[0] ?? null : byQuery.data;
  }
  return null;
}

export async function fetchUserPosts(username: string): Promise<BackendPost[]> {
  const res = await apiRequest<BackendPost[]>(
    `/api/posts?author=${encodeURIComponent(username)}`
  );
  return res.ok && Array.isArray(res.data) ? res.data : [];
}

export async function changeLivePassword(currentPassword: string, newPassword: string) {
  return apiRequest<{ ok?: boolean; error?: string }>('/api/account/password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function deleteLiveAccount(userId: string): Promise<boolean> {
  const res = await apiRequest(`/api/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
  return res.ok;
}

export async function fetchSpotifyStatus(): Promise<{ configured: boolean } | null> {
  const res = await apiRequest<{ configured: boolean }>('/api/spotify/status');
  return res.ok ? res.data : null;
}

export function getSpotifyConnectUrl(userId: string): string {
  return `${BACKEND_RENDER_URL}/api/spotify/login?userId=${encodeURIComponent(userId)}`;
}

export async function disconnectSpotify(userId: string): Promise<BackendUser | null> {
  const res = await apiRequest<BackendUser>(
    `/api/users/${encodeURIComponent(userId)}/spotify/disconnect`,
    { method: 'POST' }
  );
  return res.ok ? res.data : null;
}

export interface SpotifyNowPlayingTrack {
  isPlaying?: boolean;
  trackName?: string;
  artistNames?: string;
  artistName?: string;
  albumName?: string;
  albumArt?: string;
  trackUrl?: string;
  progressMs?: number;
  durationMs?: number;
  fetchedAt?: number;
}

export interface SpotifyNowPlayingResponse {
  connected?: boolean;
  playing?: SpotifyNowPlayingTrack | null;
}

export async function fetchSpotifyNowPlaying(
  userId: string
): Promise<SpotifyNowPlayingResponse | null> {
  const res = await apiRequest<SpotifyNowPlayingResponse>(
    `/api/users/${encodeURIComponent(userId)}/spotify/now-playing`
  );
  if (!res.ok || !res.data) return null;
  if (res.data.playing && typeof res.data.playing.fetchedAt !== 'number') {
    res.data.playing.fetchedAt = Date.now();
  }
  return res.data;
}

export async function searchSpotifyTracks(
  query: string,
  limit = 5
): Promise<{ tracks: SpotifySearchTrack[]; error?: string }> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return { tracks: [] };
  const res = await apiRequest<{ tracks?: SpotifySearchTrack[] }>(
    `/api/spotify/search?q=${encodeURIComponent(trimmed)}&limit=${limit}`
  );
  if (!res.ok || !res.data) {
    return { tracks: [], error: res.error || 'Spotify search unavailable' };
  }
  const tracks = Array.isArray(res.data.tracks)
    ? res.data.tracks.map((t) => ({
        ...t,
        spotifyUrl: t.spotifyUrl || (t as unknown as { trackUrl?: string }).trackUrl,
      }))
    : [];
  return { tracks };
}

export interface ListenSession {
  id: string;
  hostId?: string;
  hostUsername: string;
  trackUri?: string;
  trackName?: string;
  artistNames?: string;
  albumArt?: string;
  isPlaying?: boolean;
  progressMs?: number;
  durationMs?: number;
  participants: string[];
  updatedAt?: string;
}

export async function fetchListenSessions(): Promise<ListenSession[]> {
  const res = await apiRequest<ListenSession[]>('/api/listen/sessions');
  return res.ok && Array.isArray(res.data) ? res.data : [];
}

export async function createListenSession(hostId: string): Promise<ListenSession | null> {
  const res = await apiRequest<ListenSession>('/api/listen/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hostId }),
  });
  return res.ok ? res.data : null;
}

export async function joinListenSession(
  sessionId: string,
  userId: string
): Promise<ListenSession | null> {
  const res = await apiRequest<ListenSession>(
    `/api/listen/sessions/${encodeURIComponent(sessionId)}/join`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    }
  );
  return res.ok ? res.data : null;
}

export async function leaveListenSession(sessionId: string, userId: string): Promise<boolean> {
  const res = await apiRequest(
    `/api/listen/sessions/${encodeURIComponent(sessionId)}/leave`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    }
  );
  return res.ok;
}

export async function endListenSession(sessionId: string, userId: string): Promise<boolean> {
  const res = await apiRequest(
    `/api/listen/sessions/${encodeURIComponent(sessionId)}/end`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    }
  );
  return res.ok;
}

export async function syncMeToListenSession(
  sessionId: string,
  userId: string
): Promise<{ synced: boolean; reason?: string }> {
  const res = await apiRequest<{ synced?: boolean; reason?: string }>(
    `/api/listen/sessions/${encodeURIComponent(sessionId)}/sync-me`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    }
  );
  if (res.ok && res.data) {
    return { synced: Boolean(res.data.synced), reason: res.data.reason };
  }
  return { synced: false, reason: res.error || "Couldn't sync with Spotify." };
}

export async function connectRobloxAccount(userId: string, username: string) {
  return apiRequest<BackendUser>(`/api/users/${encodeURIComponent(userId)}/roblox`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username }),
  });
}

export async function disconnectRobloxAccount(userId: string): Promise<BackendUser | null> {
  const res = await apiRequest<BackendUser>(
    `/api/users/${encodeURIComponent(userId)}/roblox`,
    { method: 'DELETE' }
  );
  return res.ok ? res.data : null;
}

export interface RobloxPresenceResponse {
  connected?: boolean;
  robloxUsername?: string;
  avatarUrl?: string;
  profileUrl?: string;
  presence?: {
    inGame?: boolean;
    inStudio?: boolean;
    isInStudio?: boolean;
    online?: boolean;
    isOnline?: boolean;
    userPresenceType?: number;
    status?: string;
    gameName?: string | null;
    placeName?: string | null;
    lastLocation?: string | null;
    gameUrl?: string | null;
    gameIconUrl?: string | null;
    placeId?: number | string | null;
  } | null;
}

export async function fetchRobloxPresence(
  userId: string
): Promise<RobloxPresenceResponse | null> {
  const res = await apiRequest<RobloxPresenceResponse>(
    `/api/users/${encodeURIComponent(userId)}/roblox/presence`
  );
  return res.ok ? res.data : null;
}

export interface SteamNowPlayingResponse {
  steamName?: string;
  avatarUrl?: string;
  playing?: {
    gameId?: string | number;
    gameName?: string;
    gameUrl?: string;
  } | null;
}

export async function fetchSteamNowPlaying(
  userId: string
): Promise<SteamNowPlayingResponse | null> {
  const res = await apiRequest<SteamNowPlayingResponse>(
    `/api/users/${encodeURIComponent(userId)}/steam/now-playing`
  );
  return res.ok ? res.data : null;
}

export interface BackendChatReport {
  id: string;
  room?: string;
  messageAuthor?: string;
  reporter?: string;
  reportedAt?: string | number;
  messageBody?: string;
  reason?: string;
  status?: string;
  messageId?: string;
}

export async function fetchBackendChatReports(): Promise<BackendChatReport[] | null> {
  const res = await apiRequest<BackendChatReport[]>('/api/admin/chat-reports');
  if (!res.ok || !Array.isArray(res.data)) return null;
  return res.data;
}

export async function updateBackendChatReport(
  reportId: string,
  action: 'resolve' | 'ignore'
): Promise<boolean> {
  const res = await apiRequest<{ ok?: boolean }>(
    `/api/admin/chat-reports/${encodeURIComponent(reportId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    }
  );
  return res.ok;
}

export async function submitBackendChatReport(payload: {
  messageId: string;
  author: string;
  body: string;
  room: string;
  reason: string;
}): Promise<boolean> {
  const res = await apiRequest<{ ok?: boolean }>('/api/chat/reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.ok;
}

export async function fetchBackendMaintenance(): Promise<boolean | null> {
  const res = await apiRequest<{ maintenance?: boolean }>('/api/admin/maintenance');
  if (!res.ok || !res.data || typeof res.data.maintenance !== 'boolean') return null;
  return res.data.maintenance;
}

export async function setBackendMaintenance(enabled: boolean): Promise<boolean> {
  const res = await apiRequest<{ ok?: boolean; maintenance?: boolean }>(
    '/api/admin/maintenance',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ maintenance: enabled }),
    }
  );
  return res.ok;
}

export async function toggleBackendUserLock(
  userId: string,
  locked: boolean
): Promise<boolean> {
  const res = await apiRequest<{ ok?: boolean }>(
    `/api/users/${encodeURIComponent(userId)}/lock`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ locked }),
    }
  );
  return res.ok;
}

export async function banBackendUser(userId: string): Promise<boolean> {
  const res = await apiRequest<{ ok?: boolean }>(
    `/api/users/${encodeURIComponent(userId)}/ban`,
    { method: 'POST' }
  );
  return res.ok;
}

export async function unbanBackendUser(userId: string): Promise<boolean> {
  const res = await apiRequest<{ ok?: boolean }>(
    `/api/users/${encodeURIComponent(userId)}/unban`,
    { method: 'POST' }
  );
  return res.ok;
}
