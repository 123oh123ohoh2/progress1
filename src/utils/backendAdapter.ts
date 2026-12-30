import { STUDIO_STICKERS } from '../data/stickers';
import { extractCallLogFromText } from './callProtocol';
import { extractDmGameFromText } from './dmGames';
import { extractWatchInviteFromText } from './watchParty';
import type {
  ChannelMessage,
  ChatChannel,
  ChatGameData,
  ChatReplyRef,
  ChatSongData,
  DirectMessage,
  DirectThread,
  MakerProfile,
  NotificationItem,
  PinComment,
  PostContentBlock,
  ProgressPin,
} from '../types/studio';

export interface BackendUser {
  id: string;
  username: string;
  name?: string;
  avatar?: string | null;
  bannerImage?: string | null;
  bio?: string;
  joined?: string;
  timezone?: string;
  spotify?: string | null;
  email?: string | null;
  emailNotifications?: boolean;
  following?: string[];
  followers?: string[];
  badges?: string[];
  displayBadge?: string | null;
  streak?: number;
  adminRole?: string;
  lastActive?: string | number | null;
  last_active?: string | number | null;
  lastSeen?: string | number | null;
  last_seen?: string | number | null;
  lastActiveAt?: string | number | null;
  last_active_at?: string | number | null;
  lastSeenAt?: string | number | null;
  last_seen_at?: string | number | null;
  lastOnline?: string | number | null;
  last_online?: string | number | null;
  seenAt?: string | number | null;
  seen_at?: string | number | null;
  spotifyAccount?: { connected?: boolean; displayName?: string };
  robloxAccount?: { connected?: boolean; robloxUsername?: string };
}

export interface BackendPost {
  id: string;
  author: string;
  title: string;
  date?: string;
  createdAt?: string;
  cover?: string | null;
  excerpt?: string;
  content?: string;
  likes?: number;
  likedBy?: string[];
  category?: string | null;
}

export interface BackendComment {
  id: string;
  postId: string;
  author: string;
  body?: string;
  image?: string | null;
  time?: string;
}

export interface BackendChatRoom {
  room: string;
  label?: string;
  topic?: string;
  unreadCount?: number;
}

export interface BackendConversation {
  room: string;
  with: string;
  lastReadAt?: string;
  peerLastReadAt?: string;
  lastReadBy?: Record<string, string>;
  lastMessage?: {
    id?: string;
    author?: string;
    body?: string;
    image?: string | null;
    time?: string;
  };
  unreadCount?: number;
}

export interface BackendChatMessage {
  id: string;
  room: string;
  author: string;
  type?: string;
  msgType?: string;
  body?: string;
  image?: string | null;
  replyTo?: ChatReplyRef | null;
  songData?: ChatSongData | null;
  gameData?: ChatGameData | null;
  readBy?: string[];
  seenBy?: string[];
  seen?: boolean;
  isRead?: boolean;
  read?: boolean;
  seenAt?: string;
  readAt?: string;
  time?: string;
  reactions?: Record<string, string[]>;
}

export interface BackendNotification {
  id: string;
  type: string;
  actor?: string;
  postId?: string;
  postTitle?: string;
  room?: string;
  channel?: string;
  messageId?: string;
  partyCode?: string;
  badge?: string;
  badgeId?: string;
  badgeLabel?: string;
  badgeName?: string;
  title?: string;
  body?: string;
  time?: string;
  seen?: boolean;
  recipient?: string;
}

const AVATAR_PALETTE = [
  '#D9482B',
  '#2563EB',
  '#2E6F40',
  '#B45309',
  '#7C3AED',
  '#0F766E',
  '#BE185D',
];

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function getStickerTokenId(stickerId: string): string {
  return stickerId === 'duo817' ? '817x2' : stickerId;
}

export function stickerUrlToToken(stickerUrl?: string): string | null {
  if (!stickerUrl) return null;
  const match = STUDIO_STICKERS.find((s) => s.url === stickerUrl);
  if (!match) return null;
  return `:${getStickerTokenId(match.id)}:`;
}

export function tokenToStickerUrl(tokenName: string): string | undefined {
  const clean = tokenName.trim().toLowerCase();
  const normalizedId = clean === '817x2' ? 'duo817' : clean;
  return STUDIO_STICKERS.find((s) => s.id === normalizedId)?.url;
}

export function extractStickerFromText(rawText?: string | null): {
  cleanText: string;
  stickerUrl?: string;
} {
  const text = String(rawText || '').trim();
  if (!text) return { cleanText: '' };

  let foundStickerUrl: string | undefined;
  const cleaned = text
    .replace(/:([a-z0-9_]+):/gi, (full, name: string) => {
      const url = tokenToStickerUrl(name);
      if (url && !foundStickerUrl) {
        foundStickerUrl = url;
        return '';
      }
      return full;
    })
    .replace(/\s+/g, ' ')
    .trim();

  return {
    cleanText: cleaned,
    stickerUrl: foundStickerUrl,
  };
}

export function resolveReactionEmoticon(reactionKey: string): {
  isEmoticon: boolean;
  token: string;
  url?: string;
  label: string;
} {
  const raw = String(reactionKey || '').trim();
  if (!raw) {
    return { isEmoticon: false, token: '', label: '' };
  }
  const colonMatch = raw.match(/^:([a-z0-9_]+):$/i);
  if (colonMatch) {
    const url = tokenToStickerUrl(colonMatch[1]);
    if (url) {
      const sticker = STUDIO_STICKERS.find((s) => s.url === url);
      return {
        isEmoticon: true,
        token: `:${getStickerTokenId(sticker?.id || colonMatch[1])}:`,
        url,
        label: sticker?.label || colonMatch[1],
      };
    }
  }
  const directById = tokenToStickerUrl(raw);
  if (directById) {
    const sticker = STUDIO_STICKERS.find((s) => s.url === directById);
    return {
      isEmoticon: true,
      token: `:${getStickerTokenId(sticker?.id || raw)}:`,
      url: directById,
      label: sticker?.label || raw,
    };
  }
  const byUrl = STUDIO_STICKERS.find((s) => s.url === raw);
  if (byUrl) {
    return {
      isEmoticon: true,
      token: `:${getStickerTokenId(byUrl.id)}:`,
      url: byUrl.url,
      label: byUrl.label,
    };
  }
  return {
    isEmoticon: false,
    token: raw,
    label: raw,
  };
}

export function toggleMessageReactionList(
  reactions: { emoji: string; count: number; reacted: boolean }[] = [],
  emoji: string
): { emoji: string; count: number; reacted: boolean }[] {
  const found = reactions.find((r) => r.emoji === emoji);
  if (!found) {
    return [...reactions, { emoji, count: 1, reacted: true }];
  }
  const nextReacted = !found.reacted;
  const nextCount = found.count + (nextReacted ? 1 : -1);
  if (nextCount <= 0) {
    return reactions.filter((r) => r.emoji !== emoji);
  }
  return reactions.map((r) =>
    r.emoji === emoji ? { ...r, count: nextCount, reacted: nextReacted } : r
  );
}

export function encodeStickerMessage(text: string, stickerUrl?: string): string {
  const clean = text.trim();
  const token = stickerUrlToToken(stickerUrl);
  if (!token) return clean;
  if (!clean) return token;
  return `${clean} ${token}`;
}

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&hellip;/g, '…')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

export function htmlToReadableText(html?: string | null): string {
  if (!html) return '';
  const withBreaks = html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|h1|h2|h3|h4|blockquote|li|div)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');
  return decodeHtmlEntities(withBreaks)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function textToSafeHtml(text: string): string {
  const escape = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (paragraphs.length === 0) return '<p></p>';
  return paragraphs
    .map((p) => `<p>${escape(p).replace(/\n/g, '<br />')}</p>`)
    .join('');
}

export function normalizeMediaUrl(raw?: string | null): string | undefined {
  const val = String(raw || '').trim();
  if (!val) return undefined;

  const emoticonMatch = val.match(/(?:^|\/)images\/emoticons\/([a-z0-9_]+)\.png$/i);
  if (emoticonMatch) {
    return tokenToStickerUrl(emoticonMatch[1]);
  }

  if (val.startsWith('/assets/')) return val;
  if (/^data:image\/(?:png|jpe?g|gif|webp);base64,/i.test(val)) return val;

  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      // If the old Supabase storage is bandwidth-limited / offline, we can route through a proxy or render safe cat sticker fallback
      if (parsed.hostname.includes('supabase.co')) {
        // Return original URL but allow image error handlers to gracefully fall back
        return parsed.toString();
      }
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function getAllowedEmbedKind(
  rawSrc?: string | null
): { kind: 'youtube' | 'spotify'; src: string } | null {
  const val = String(rawSrc || '').trim();
  if (!val) return null;
  try {
    const parsed = new URL(val);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      (host === 'youtube.com' ||
        host === 'www.youtube.com' ||
        host === 'youtube-nocookie.com' ||
        host === 'www.youtube-nocookie.com') &&
      parsed.pathname.startsWith('/embed/')
    ) {
      return { kind: 'youtube', src: parsed.toString() };
    }
    if (host === 'open.spotify.com' && parsed.pathname.startsWith('/embed/')) {
      return { kind: 'spotify', src: parsed.toString() };
    }
  } catch {
    return null;
  }
  return null;
}

const SPOTIFY_EMBED_TYPES = new Set(['track', 'album', 'playlist', 'artist', 'episode', 'show']);
const SPOTIFY_EMBED_HEIGHTS: Record<string, number> = {
  track: 152,
  episode: 232,
  show: 232,
  album: 352,
  playlist: 352,
  artist: 352,
};

export function parseSpotifyEmbed(
  raw?: string | null
): { type: string; id: string; embedUrl: string; height: number } | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  let match = trimmed.match(
    /^https:\/\/open\.spotify\.com\/(?:intl-[a-zA-Z-]+\/)?(track|album|playlist|artist|episode|show)\/([a-zA-Z0-9]+)(?:\?\S*)?$/i
  );
  if (!match) {
    match = trimmed.match(/^spotify:(track|album|playlist|artist|episode|show):([a-zA-Z0-9]+)$/i);
  }
  if (!match) return null;
  const type = match[1].toLowerCase();
  if (!SPOTIFY_EMBED_TYPES.has(type)) return null;
  return {
    type,
    id: match[2],
    embedUrl: `https://open.spotify.com/embed/${type}/${match[2]}?utm_source=generator`,
    height: SPOTIFY_EMBED_HEIGHTS[type] || 352,
  };
}

function extractAttr(attrs: string, attrName: string): string | undefined {
  const re = new RegExp(
    `(?:^|\\s)${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    'i'
  );
  const match = attrs.match(re);
  if (!match) return undefined;
  return decodeHtmlEntities(match[1] ?? match[2] ?? match[3] ?? '');
}

export function parseBackendPostContent(html?: string | null): {
  blocks: PostContentBlock[];
  inlineImages: string[];
} {
  if (!html || !html.trim()) {
    return { blocks: [], inlineImages: [] };
  }

  const blocks: PostContentBlock[] = [];
  const inlineImages: string[] = [];
  const seenImages = new Set<string>();

  let currentKind: 'paragraph' | 'heading' | 'quote' = 'paragraph';
  let textBuffer = '';

  const flushText = () => {
    const cleaned = decodeHtmlEntities(textBuffer)
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    textBuffer = '';
    if (!cleaned) return;
    blocks.push({ type: currentKind, text: cleaned });
  };

  const addImage = (rawSrc?: string, rawAlt?: string) => {
    const src = normalizeMediaUrl(rawSrc);
    if (!src) return;
    if (!seenImages.has(src)) {
      seenImages.add(src);
      inlineImages.push(src);
    }
    blocks.push({
      type: 'image',
      src,
      alt: rawAlt?.trim() || undefined,
    });
  };

  const tokenRe = /<(\/?)([a-z0-9-]+)([^>]*)>|([^<]+)/gi;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(html)) !== null) {
    if (match[4] !== undefined) {
      textBuffer += match[4];
      continue;
    }

    const isClose = match[1] === '/';
    const tag = match[2].toLowerCase();
    const attrs = match[3] || '';

    if (tag === 'script' || tag === 'style') {
      continue;
    }

    if (tag === 'br') {
      if (textBuffer && !textBuffer.endsWith('\n')) {
        textBuffer += '\n';
      }
      continue;
    }

    if (tag === 'img' && !isClose) {
      flushText();
      addImage(extractAttr(attrs, 'src'), extractAttr(attrs, 'alt'));
      continue;
    }

    if (tag === 'iframe' && !isClose) {
      flushText();
      const embed = getAllowedEmbedKind(extractAttr(attrs, 'src'));
      if (embed) {
        blocks.push({ type: 'embed', kind: embed.kind, src: embed.src });
      }
      continue;
    }

    if ((tag === 'video' || tag === 'source') && !isClose) {
      const videoSrc = normalizeMediaUrl(extractAttr(attrs, 'src'));
      if (videoSrc) {
        flushText();
        blocks.push({ type: 'video', src: videoSrc });
      }
      continue;
    }

    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
      flushText();
      currentKind = isClose ? 'paragraph' : 'heading';
      continue;
    }

    if (tag === 'blockquote') {
      flushText();
      currentKind = isClose ? 'paragraph' : 'quote';
      continue;
    }

    if (tag === 'p' || tag === 'div' || tag === 'li' || tag === 'figure') {
      flushText();
      if (!isClose && tag === 'li') {
        textBuffer = '• ';
      }
      continue;
    }
  }

  flushText();
  return { blocks, inlineImages };
}

export function buildSafeRichPostHtml(
  text: string,
  extraImageUrls: string[] = []
): string {
  const baseHtml = textToSafeHtml(text);
  const safeExtras = extraImageUrls
    .map((u) => normalizeMediaUrl(u))
    .filter((u): u is string => Boolean(u))
    .map((u) => {
      const escaped = u
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      return `<p><img src="${escaped}" alt="" /></p>`;
    })
    .join('');
  return `${baseHtml}${safeExtras}`;
}

export function formatRelativeTime(iso?: string): string {
  if (!iso) return 'recently';
  const ts = new Date(iso.includes('T') ? iso : `${iso}T12:00:00Z`).getTime();
  if (Number.isNaN(ts)) return iso;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatClockTime(iso?: string): string {
  if (!iso) return '';
  const trimmed = iso.trim();
  if (!trimmed) return '';
  // Convert legacy 24-hour "HH:mm" strings (e.g. "14:09" -> "2:09 PM", "09:20" -> "9:20 AM")
  const hhmmMatch = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (hhmmMatch) {
    const h24 = Number(hhmmMatch[1]);
    const mins = hhmmMatch[2];
    if (h24 >= 0 && h24 <= 23 && Number(mins) >= 0 && Number(mins) <= 59) {
      const suffix = h24 >= 12 ? 'PM' : 'AM';
      const h12 = h24 % 12 || 12;
      return `${h12}:${mins} ${suffix}`;
    }
  }
  // Leave already formatted 12-hour or human labels (e.g. "Yesterday", "2:09 PM") intact
  if (/^\d{1,2}:\d{2}\s*(AM|PM)$/i.test(trimmed)) return trimmed.toUpperCase();
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return trimmed;
  const h24 = date.getHours();
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  const mins = String(date.getMinutes()).padStart(2, '0');
  return `${h12}:${mins} ${suffix}`;
}

export function formatCompactRelativeTime(iso?: string, nowMs = Date.now()): string {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  const diffWeek = Math.floor(diffDay / 7);
  if (diffWeek < 5) return `${diffWeek}w`;
  const diffMonth = Math.floor(diffDay / 30);
  if (diffMonth < 12) return `${diffMonth}mo`;
  return `${Math.max(1, Math.floor(diffDay / 365))}y`;
}

export function normalizeBackendCategory(
  raw?: string | null
): ProgressPin['category'] {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'development' || val === 'dev' || val === 'code' || val === 'tech') {
    return 'development';
  }
  if (val === 'creative' || val === 'art' || val === 'design' || val === 'writing') {
    return 'creative';
  }
  return 'random';
}

export function normalizePresenceStatus(
  raw: unknown
): 'online' | 'idle' | 'offline' {
  if (raw === true) return 'online';
  if (typeof raw !== 'string') return 'offline';
  const norm = raw.trim().toLowerCase();
  if (
    norm === 'online' ||
    norm === 'active' ||
    norm === 'active now' ||
    norm === 'busy' ||
    norm === 'dnd'
  ) {
    return 'online';
  }
  if (norm === 'idle' || norm === 'away') {
    return 'idle';
  }
  return 'offline';
}

export function mapBackendUserToMaker(
  user: BackendUser,
  currentUser: BackendUser | null,
  onlineStatuses: Record<string, string>
): MakerProfile {
  const username = user.username;
  const displayName = (user.name || username).trim();
  const words = displayName.split(/\s+/).filter(Boolean);
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : displayName.slice(0, 2).toUpperCase() || 'MK';

  const usernameLower = username.toLowerCase();
  const matchedStatus =
    onlineStatuses[username] ??
    Object.entries(onlineStatuses).find(([k]) => k.toLowerCase() === usernameLower)?.[1];
  const isSelf = Boolean(
    currentUser?.username && currentUser.username.toLowerCase() === usernameLower
  );
  const status = normalizePresenceStatus(
    matchedStatus !== undefined ? matchedStatus : isSelf ? 'online' : 'offline'
  );
  const online = status === 'online' || status === 'idle';
  const isFollowing = Boolean(
    currentUser?.following?.some((f) => f.toLowerCase() === usernameLower)
  );
  const h = hashString(username);

  const badgeLabel =
    user.displayBadge ||
    (user.badges?.find((b) => b !== 'dexterity' && b !== 'beta_access') ??
      (user.badges?.includes('beta_access') ? 'beta_access' : null));

  return {
    id: username,
    backendId: user.id,
    name: displayName,
    handle: username,
    avatarColor: AVATAR_PALETTE[h % AVATAR_PALETTE.length],
    avatarInitials: initials,
    avatarImageUrl: user.avatar || undefined,
    avatarSticker:
      !user.avatar && STUDIO_STICKERS[h % STUDIO_STICKERS.length]
        ? STUDIO_STICKERS[h % STUDIO_STICKERS.length].url
        : undefined,
    role: badgeLabel ? badgeLabel.replace(/_/g, ' ') : 'Maker',
    bio: user.bio?.trim() || 'Building and logging progress in public.',
    streakDays: typeof user.streak === 'number' ? user.streak : 0,
    online,
    presenceState:
      status === 'online' ? 'online' : status === 'idle' ? 'idle' : 'offline',
    statusText:
      status === 'online' ? 'active now' : status === 'idle' ? 'idle' : 'offline',
    following: isFollowing,
    followers: user.followers ?? [],
    followingHandles: user.following ?? [],
    followersCount: user.followers?.length ?? 0,
    followingCount: user.following?.length ?? 0,
    badges: user.badges ?? [],
    displayBadge: user.displayBadge ?? null,
    joined: user.joined,
    timezone: user.timezone,
    bannerImage: user.bannerImage ?? null,
    spotify: user.spotify ?? null,
    email: user.email ?? null,
    emailNotifications: user.emailNotifications,
    adminRole: user.adminRole,
    lastActive: extractBackendLastActive(user),
    spotifyAccount: user.spotifyAccount,
    robloxAccount: user.robloxAccount,
  };
}

export function mapBackendPostToPin(
  post: BackendPost,
  currentUsername: string | null,
  existingPin?: ProgressPin
): ProgressPin {
  const parsedContent = parseBackendPostContent(post.content);
  const rawBody = post.content ? htmlToReadableText(post.content) : post.excerpt || '';
  const { cleanText, stickerUrl: bodySticker } = extractStickerFromText(rawBody);
  const note = cleanText || htmlToReadableText(post.excerpt) || post.title;
  const h = hashString(post.id || post.title);
  const iso = post.createdAt || post.date || new Date().toISOString();
  const timestampMs = new Date(iso.includes('T') ? iso : `${iso}T12:00:00Z`).getTime() || Date.now();
  const likedBy = post.likedBy || [];
  const likedByMe = currentUsername ? likedBy.includes(currentUsername) : false;

  const coverUrl = normalizeMediaUrl(post.cover) ?? existingPin?.imageUrl;
  const inlineImages =
    parsedContent.inlineImages.length > 0
      ? parsedContent.inlineImages
      : existingPin?.galleryImages?.filter((u) => u !== coverUrl) ?? [];

  const galleryImages = Array.from(
    new Set([coverUrl, ...inlineImages].filter((u): u is string => Boolean(u)))
  );
  const primaryImage = coverUrl || galleryImages[0];
  const resolvedBlocks =
    parsedContent.blocks.length > 0 ? parsedContent.blocks : existingPin?.bodyBlocks;

  const visualType: ProgressPin['visualType'] = primaryImage
    ? 'image'
    : bodySticker
    ? 'sticker'
    : 'specimen';

  const aspectChoices: ProgressPin['aspectRatio'][] = ['4/3', '3/4', '1/1', '4/5'];
  const category = normalizeBackendCategory(post.category);
  const extractedHashtags = extractHashtags(`${post.title || ''} ${note || ''}`);
  const mergedTags = Array.from(
    new Set([
      ...(post.category ? [category] : ['progress']),
      ...extractedHashtags,
    ])
  );

  return {
    id: post.id,
    title: post.title || 'Untitled entry',
    note,
    category,
    authorId: post.author,
    createdAt: formatRelativeTime(iso),
    timestampMs,
    visualType,
    imageUrl: primaryImage,
    galleryImages: galleryImages.length > 0 ? galleryImages : undefined,
    bodyBlocks: resolvedBlocks,
    isLivePost: true,
    stickerUrl: bodySticker,
    aspectRatio: visualType === 'image' ? '4/3' : aspectChoices[h % aspectChoices.length],
    specimenVariant: visualType === 'specimen' ? 'type-note' : undefined,
    specimenMeta:
      visualType === 'specimen'
        ? {
            primaryLabel: post.title,
            secondaryLabel: `@${post.author} · ${category}`,
            codeLine: note.slice(0, 64),
          }
        : undefined,
    likes: typeof post.likes === 'number' ? post.likes : likedBy.length,
    likedByMe,
    saves: existingPin?.saves ?? 0,
    comments: existingPin?.comments ?? [],
    tags: mergedTags,
  };
}

export function mapBackendCommentToPinComment(
  comment: BackendComment,
  makersById: Record<string, MakerProfile>
): PinComment {
  const { cleanText, stickerUrl } = extractStickerFromText(comment.body);
  const author = makersById[comment.author];
  return {
    id: comment.id,
    authorId: comment.author,
    authorName: author?.name ?? comment.author,
    authorHandle: comment.author,
    text: cleanText,
    stickerUrl: stickerUrl || undefined,
    imageUrl: comment.image || undefined,
    createdAt: formatRelativeTime(comment.time),
  };
}

export function mapBackendRoomToChannel(room: BackendChatRoom): ChatChannel {
  return {
    id: room.room,
    slug: (room.label || room.room).replace(/^#/, ''),
    topic: room.topic || 'Studio channel',
    unreadCount: room.unreadCount ?? 0,
  };
}

function resolveMessageType(
  rawType?: string,
  songData?: ChatSongData | null,
  gameData?: ChatGameData | null
): ChannelMessage['msgType'] {
  if (songData || rawType === 'song') return 'song';
  if (gameData || rawType === 'game') return 'game';
  if (rawType === 'join') return 'join';
  if (rawType === 'poll') return 'poll';
  if (rawType === 'listentogether') return 'listentogether';
  return 'text';
}

export function mapBackendMessageToChannelMessage(
  msg: BackendChatMessage,
  currentUsername: string | null
): ChannelMessage {
  const { cleanText: textWithoutCallLog, callLog } = extractCallLogFromText(msg.body);
  const { cleanText: textWithoutGame, dmGame } = extractDmGameFromText(textWithoutCallLog);
  const { cleanText: textWithoutInvite, watchInvite } = extractWatchInviteFromText(textWithoutGame);
  const { cleanText, stickerUrl } = extractStickerFromText(textWithoutInvite);
  const reactions = Object.entries(msg.reactions || {}).map(([emoji, users]) => ({
    emoji,
    count: users.length,
    reacted: currentUsername ? users.includes(currentUsername) : false,
  }));
  const songData = msg.songData || undefined;
  const gameData = msg.gameData || undefined;

  return {
    id: msg.id,
    channelId: msg.room,
    authorId: msg.author,
    text: cleanText,
    msgType: dmGame ? 'game' : resolveMessageType(msg.msgType || msg.type, songData, gameData),
    stickerUrl,
    imageUrl: msg.image || undefined,
    replyTo: msg.replyTo || undefined,
    songData,
    gameData,
    watchInvite,
    dmGame,
    callLog,
    createdAt: formatClockTime(msg.time),
    reactions,
  };
}

function inferDmParticipant(
  room: string,
  currentUsername?: string | null,
  explicitWith?: string | null
): string {
  if (explicitWith && explicitWith.trim()) {
    return explicitWith.trim();
  }
  const meLower = currentUsername?.trim().toLowerCase() ?? '';
  const parts = room
    .replace(/^dm:/i, '')
    .split(':')
    .map((p) => p.trim())
    .filter(Boolean);
  if (meLower) {
    const other = parts.find((p) => p.toLowerCase() !== meLower);
    if (other) return other;
  }
  return parts[0] || '';
}

function resolvePeerReadIso(
  conv: BackendConversation,
  peerLower: string | null,
  meLower: string | null
): string | undefined {
  if (conv.peerLastReadAt) return conv.peerLastReadAt;
  if (!conv.lastReadBy) return undefined;
  if (peerLower) {
    const match = Object.entries(conv.lastReadBy).find(
      ([u]) => u.toLowerCase() === peerLower
    )?.[1];
    if (match) return match;
  }
  if (meLower) {
    return Object.entries(conv.lastReadBy).find(
      ([u]) => u.toLowerCase() !== meLower
    )?.[1];
  }
  return undefined;
}

function mapSingleBackendDmMessage(
  m: BackendChatMessage,
  meLower: string | null,
  peerReadIso: string | undefined,
  peerReadMs: number
): DirectMessage {
  const { cleanText: textWithoutCallLog, callLog } = extractCallLogFromText(m.body);
  const { cleanText: textWithoutGame, dmGame } = extractDmGameFromText(textWithoutCallLog);
  const { cleanText: textWithoutInvite, watchInvite } =
    extractWatchInviteFromText(textWithoutGame);
  const { cleanText, stickerUrl } = extractStickerFromText(textWithoutInvite);
  const songData = m.songData || undefined;
  const gameData = m.gameData || undefined;
  const authorLower = m.author?.toLowerCase() ?? '';
  const readers = [
    ...(Array.isArray(m.readBy) ? m.readBy : []),
    ...(Array.isArray(m.seenBy) ? m.seenBy : []),
  ];
  const readByOthers = readers.some((u) => {
    const uLower = String(u || '').toLowerCase();
    if (!uLower) return false;
    return meLower ? uLower !== meLower : uLower !== authorLower;
  });
  const msgMs = m.time ? Date.parse(m.time) : Number.NaN;
  const seenByCursor =
    !Number.isNaN(peerReadMs) && !Number.isNaN(msgMs) && peerReadMs >= msgMs;
  const rawSeenAt =
    m.seenAt || m.readAt || (seenByCursor ? peerReadIso : undefined);
  const reactions = Object.entries(m.reactions || {}).map(([emoji, users]) => ({
    emoji,
    count: users.length,
    reacted: meLower ? users.some((u) => String(u).toLowerCase() === meLower) : false,
  }));
  return {
    id: m.id,
    senderId: m.author,
    text: cleanText,
    msgType: dmGame
      ? 'game'
      : resolveMessageType(m.msgType || m.type, songData, gameData),
    stickerUrl,
    imageUrl: m.image || undefined,
    replyTo: m.replyTo || undefined,
    songData,
    gameData,
    watchInvite,
    dmGame,
    callLog,
    seenByPeer: Boolean(
      m.seen || m.isRead || m.read || readByOthers || seenByCursor
    ),
    seenAt: rawSeenAt ? formatClockTime(rawSeenAt) : undefined,
    deliveryStatus: 'sent',
    reactions,
    createdAt: formatClockTime(m.time),
    createdAtIso: m.time || undefined,
  };
}

function applyPeerReplyReadInference(
  messages: DirectMessage[],
  meLower: string | null
): DirectMessage[] {
  if (!meLower || messages.length === 0) return messages;
  let lastPeerIdx = -1;
  let lastPeerTime = '';
  let lastPeerMs = Number.NaN;
  for (let i = messages.length - 1; i >= 0; i--) {
    const senderLower = messages[i].senderId?.toLowerCase() ?? '';
    if (senderLower && senderLower !== meLower && senderLower !== 'me') {
      lastPeerIdx = i;
      lastPeerTime = messages[i].createdAtIso || messages[i].createdAt || '';
      lastPeerMs = messages[i].createdAtIso
        ? Date.parse(messages[i].createdAtIso!)
        : Number.NaN;
      break;
    }
  }
  if (lastPeerIdx <= 0) return messages;

  let changed = false;
  const next = messages.map((m, idx) => {
    const senderLower = m.senderId?.toLowerCase() ?? '';
    const isMine = senderLower === meLower || senderLower === 'me';
    if (!isMine || m.seenByPeer || idx >= lastPeerIdx) return m;
    const myMs = m.createdAtIso ? Date.parse(m.createdAtIso) : Number.NaN;
    if (!Number.isNaN(myMs) && !Number.isNaN(lastPeerMs) && myMs > lastPeerMs) {
      return m;
    }
    changed = true;
    return {
      ...m,
      seenByPeer: true,
      seenAt: m.seenAt || (lastPeerTime ? formatClockTime(lastPeerTime) : undefined),
    };
  });
  return changed ? next : messages;
}

export function mapBackendConversationToDmThread(
  conv: BackendConversation,
  messages: BackendChatMessage[] = [],
  currentUsername?: string | null
): DirectThread {
  const meLower = currentUsername?.toLowerCase() ?? null;
  const participantId = inferDmParticipant(conv.room, currentUsername, conv.with);
  const peerLower = participantId ? participantId.toLowerCase() : null;
  const peerReadIso = resolvePeerReadIso(conv, peerLower, meLower);
  const peerReadMs = peerReadIso ? Date.parse(peerReadIso) : Number.NaN;

  let mappedMessages: DirectMessage[] = messages.map((m) =>
    mapSingleBackendDmMessage(m, meLower, peerReadIso, peerReadMs)
  );
  mappedMessages = applyPeerReplyReadInference(mappedMessages, meLower);

  if (mappedMessages.length === 0 && conv.lastMessage) {
    const { cleanText: textWithoutCallLog, callLog } = extractCallLogFromText(
      conv.lastMessage.body
    );
    const { cleanText: textWithoutGame, dmGame } = extractDmGameFromText(
      textWithoutCallLog
    );
    const { cleanText: textWithoutInvite, watchInvite } =
      extractWatchInviteFromText(textWithoutGame);
    const { cleanText, stickerUrl } = extractStickerFromText(textWithoutInvite);
    const stubTime = conv.lastMessage.time;
    const stubMs = stubTime ? Date.parse(stubTime) : Number.NaN;
    const stubSeenByCursor =
      !Number.isNaN(peerReadMs) && !Number.isNaN(stubMs) && peerReadMs >= stubMs;
    mappedMessages.push({
      id: conv.lastMessage.id || `last-${conv.room}`,
      senderId: conv.lastMessage.author || participantId,
      text: cleanText,
      msgType: dmGame ? 'game' : undefined,
      stickerUrl,
      watchInvite,
      dmGame,
      callLog,
      imageUrl: conv.lastMessage.image || undefined,
      seenByPeer: stubSeenByCursor,
      seenAt: stubSeenByCursor && peerReadIso ? formatClockTime(peerReadIso) : undefined,
      deliveryStatus: 'sent',
      createdAt: formatClockTime(conv.lastMessage.time),
      createdAtIso: conv.lastMessage.time || undefined,
    });
  }

  const newest = mappedMessages[mappedMessages.length - 1];
  const newestIsFromMe = Boolean(
    meLower &&
      newest &&
      (newest.senderId.toLowerCase() === meLower ||
        newest.senderId.toLowerCase() === 'me')
  );

  return {
    id: conv.room,
    participantId,
    unreadCount: newestIsFromMe ? 0 : (conv.unreadCount ?? 0),
    lastReadAt: conv.lastReadAt ? formatClockTime(conv.lastReadAt) : undefined,
    messages: mappedMessages,
  };
}

function isSameOptimisticContent(a: DirectMessage, b: DirectMessage): boolean {
  return (
    a.text.trim() === b.text.trim() &&
    (a.stickerUrl || '') === (b.stickerUrl || '') &&
    (a.imageUrl || '') === (b.imageUrl || '') &&
    (a.dmGame?.gameId || '') === (b.dmGame?.gameId || '') &&
    (a.watchInvite?.partyCode || '') === (b.watchInvite?.partyCode || '') &&
    (a.callLog?.callId || '') === (b.callLog?.callId || '') &&
    (a.callLog?.outcome || '') === (b.callLog?.outcome || '') &&
    (a.callLog?.ts || 0) === (b.callLog?.ts || 0) &&
    (a.songData?.spotifyUrl || a.songData?.name || '') ===
      (b.songData?.spotifyUrl || b.songData?.name || '') &&
    (a.gameData?.prompt || '') === (b.gameData?.prompt || '')
  );
}

export function sortDmThreadsByRecency(threads: DirectThread[]): DirectThread[] {
  if (threads.length <= 1) return threads;
  const decorated = threads.map((t, idx) => {
    const last = t.messages[t.messages.length - 1];
    const ms = last?.createdAtIso ? parsePresenceTimestampMs(last.createdAtIso) : Number.NaN;
    return { t, idx, ms: Number.isNaN(ms) ? 0 : ms };
  });
  let sortedAlready = true;
  for (let i = 1; i < decorated.length; i++) {
    if (decorated[i].ms > decorated[i - 1].ms) {
      sortedAlready = false;
      break;
    }
  }
  if (sortedAlready) return threads;
  decorated.sort((a, b) => {
    if (b.ms !== a.ms) return b.ms - a.ms;
    return a.idx - b.idx;
  });
  return decorated.map((d) => d.t);
}

export function mergeDmThreadReadState(
  existing: DirectThread | undefined,
  incoming: DirectThread
): DirectThread {
  if (!existing) return incoming;
  const existingById = new Map(existing.messages.map((m) => [m.id, m]));
  const matchedIds = new Set<string>();
  let lastMatchedExistingIdx = -1;
  const mergedMessages = incoming.messages.map((m) => {
    let prev = existingById.get(m.id);
    if (!prev) {
      prev = existing.messages.find(
        (candidate) =>
          !matchedIds.has(candidate.id) &&
          candidate.deliveryStatus === 'sending' &&
          candidate.senderId.toLowerCase() === m.senderId.toLowerCase() &&
          isSameOptimisticContent(candidate, m)
      );
    }
    if (prev) {
      matchedIds.add(prev.id);
      const exIdx = existing.messages.indexOf(prev);
      if (exIdx > lastMatchedExistingIdx) lastMatchedExistingIdx = exIdx;
    }
    if (!prev) return m;
    const seenByPeer = Boolean(m.seenByPeer || prev.seenByPeer);
    const reactions =
      m.reactions && m.reactions.length > 0 ? m.reactions : prev.reactions;
    return {
      ...m,
      seenByPeer,
      seenAt: m.seenAt || prev.seenAt,
      deliveryStatus: m.deliveryStatus ?? prev.deliveryStatus ?? 'sent',
      ...(reactions && reactions.length > 0 ? { reactions } : {}),
    };
  });
  const newestIncoming = incoming.messages[incoming.messages.length - 1];
  const newestIncomingMs = newestIncoming?.createdAtIso
    ? Date.parse(newestIncoming.createdAtIso)
    : Number.NaN;
  const trailingExisting = existing.messages.filter((m, idx) => {
    if (matchedIds.has(m.id)) return false;
    if (m.deliveryStatus === 'sending' || m.deliveryStatus === 'failed') return true;
    if (m.id.startsWith('last-')) return false;
    if (idx > lastMatchedExistingIdx && m.createdAtIso) {
      const ms = Date.parse(m.createdAtIso);
      if (!Number.isNaN(ms) && (Number.isNaN(newestIncomingMs) || ms >= newestIncomingMs)) {
        return true;
      }
    }
    return false;
  });
  return {
    ...incoming,
    participantId: existing.participantId || incoming.participantId,
    lastReadAt: incoming.lastReadAt || existing.lastReadAt,
    messages:
      trailingExisting.length > 0
        ? [...mergedMessages, ...trailingExisting]
        : mergedMessages,
  };
}

export function markOptimisticDmMessageFailed(
  threads: DirectThread[],
  room: string,
  tempId: string,
  errorText = 'Not sent'
): DirectThread[] {
  const roomLower = room.toLowerCase();
  let changed = false;
  const next = threads.map((t) => {
    if (t.id.toLowerCase() !== roomLower) return t;
    let threadChanged = false;
    const nextMsgs = t.messages.map((m) => {
      if (m.id !== tempId) return m;
      if (m.deliveryStatus === 'failed' && m.errorText === errorText) return m;
      threadChanged = true;
      changed = true;
      return {
        ...m,
        deliveryStatus: 'failed' as const,
        errorText,
        seenByPeer: false,
      };
    });
    return threadChanged ? { ...t, messages: nextMsgs } : t;
  });
  return changed ? next : threads;
}

export function retryOptimisticDmMessage(
  threads: DirectThread[],
  room: string,
  tempId: string
): DirectThread[] {
  const roomLower = room.toLowerCase();
  let changed = false;
  const next = threads.map((t) => {
    if (t.id.toLowerCase() !== roomLower) return t;
    let threadChanged = false;
    const nextMsgs = t.messages.map((m) => {
      if (m.id !== tempId) return m;
      threadChanged = true;
      changed = true;
      return {
        ...m,
        deliveryStatus: 'sending' as const,
        errorText: undefined,
      };
    });
    return threadChanged ? { ...t, messages: nextMsgs } : t;
  });
  return changed ? next : threads;
}

export function removeDmMessage(
  threads: DirectThread[],
  room: string,
  messageId: string
): DirectThread[] {
  const roomLower = room.toLowerCase();
  let changed = false;
  const next = threads.map((t) => {
    if (t.id.toLowerCase() !== roomLower) return t;
    const filtered = t.messages.filter((m) => m.id !== messageId);
    if (filtered.length === t.messages.length) return t;
    changed = true;
    return { ...t, messages: filtered };
  });
  return changed ? next : threads;
}

export function appendOptimisticDmMessage(
  threads: DirectThread[],
  options: {
    room: string;
    senderId: string;
    tempId: string;
    nowIso?: string;
    participantFallback?: string;
    message: Omit<
      DirectMessage,
      'id' | 'senderId' | 'seenByPeer' | 'seenAt' | 'deliveryStatus' | 'createdAt' | 'createdAtIso'
    >;
  }
): DirectThread[] {
  const nowIso = options.nowIso || new Date().toISOString();
  const roomLower = options.room.toLowerCase();
  const optimistic: DirectMessage = {
    ...options.message,
    id: options.tempId,
    senderId: options.senderId,
    seenByPeer: false,
    deliveryStatus: 'sending',
    createdAt: formatClockTime(nowIso),
    createdAtIso: nowIso,
  };
  let foundIdx = -1;
  const next = threads.map((t, idx) => {
    if (t.id.toLowerCase() !== roomLower) return t;
    foundIdx = idx;
    return {
      ...t,
      unreadCount: 0,
      messages: [...t.messages, optimistic],
    };
  });
  if (foundIdx === 0) return next;
  if (foundIdx > 0) {
    const moved = next[foundIdx];
    return [moved, ...next.slice(0, foundIdx), ...next.slice(foundIdx + 1)];
  }
  return [
    {
      id: options.room,
      participantId: inferDmParticipant(
        options.room,
        options.senderId,
        options.participantFallback
      ),
      unreadCount: 0,
      messages: [optimistic],
    },
    ...threads,
  ];
}

export function reconcileIncomingDmMessage(
  threads: DirectThread[],
  msg: BackendChatMessage,
  options: {
    currentUsername: string | null;
    isActivelyOpen: boolean;
    tempId?: string;
    nowIso?: string;
  }
): DirectThread[] {
  const nowIso = options.nowIso || msg.time || new Date().toISOString();
  const nowClock = formatClockTime(nowIso);
  const meLower = options.currentUsername?.toLowerCase() ?? null;
  const authorLower = (msg.author || '').toLowerCase();
  const isIncoming = meLower ? authorLower !== meLower : true;
  const mappedSingle = mapBackendConversationToDmThread(
    { room: msg.room, with: inferDmParticipant(msg.room, options.currentUsername, msg.author) },
    [msg],
    options.currentUsername
  ).messages[0];
  const confirmedMsg: DirectMessage = {
    ...mappedSingle,
    deliveryStatus: 'sent',
  };

  const roomLower = msg.room.toLowerCase();
  let matchedIdx = -1;
  let stateChanged = false;

  const next = threads.map((t, idx) => {
    if (t.id.toLowerCase() !== roomLower) return t;
    matchedIdx = idx;

    const alreadyIdx = t.messages.findIndex((m) => m.id === confirmedMsg.id);
    if (alreadyIdx >= 0) {
      const existingMsg = t.messages[alreadyIdx];
      const nextSeenByPeer = Boolean(existingMsg.seenByPeer || confirmedMsg.seenByPeer);
      const nextSeenAt = existingMsg.seenAt || confirmedMsg.seenAt;
      const nextUnread = isIncoming
        ? options.isActivelyOpen
          ? 0
          : t.unreadCount
        : 0;
      const nextReactions =
        confirmedMsg.reactions && confirmedMsg.reactions.length > 0
          ? confirmedMsg.reactions
          : existingMsg.reactions;
      if (
        existingMsg.deliveryStatus === 'sent' &&
        existingMsg.seenByPeer === nextSeenByPeer &&
        existingMsg.seenAt === nextSeenAt &&
        existingMsg.text === confirmedMsg.text &&
        nextUnread === t.unreadCount &&
        nextReactions === existingMsg.reactions
      ) {
        return t;
      }
      stateChanged = true;
      const patched = {
        ...existingMsg,
        ...confirmedMsg,
        seenByPeer: nextSeenByPeer,
        seenAt: nextSeenAt,
        deliveryStatus: 'sent' as const,
        errorText: undefined,
        ...(nextReactions && nextReactions.length > 0
          ? { reactions: nextReactions }
          : {}),
      };
      const updatedMsgs = t.messages.map((m, mIdx) =>
        mIdx === alreadyIdx ? patched : m
      );
      return {
        ...t,
        unreadCount: nextUnread,
        messages: updatedMsgs,
      };
    }

    stateChanged = true;
    if (!isIncoming) {
      const optIdx = t.messages.findIndex(
        (m) =>
          (options.tempId && m.id === options.tempId) ||
          ((m.deliveryStatus === 'sending' || m.deliveryStatus === 'failed') &&
            isSameOptimisticContent(m, confirmedMsg))
      );
      if (optIdx >= 0) {
        const opt = t.messages[optIdx];
        const replaced = {
          ...confirmedMsg,
          seenByPeer: Boolean(confirmedMsg.seenByPeer || opt.seenByPeer),
          seenAt: confirmedMsg.seenAt || opt.seenAt,
          deliveryStatus: 'sent' as const,
          errorText: undefined,
        };
        return {
          ...t,
          unreadCount: 0,
          messages: t.messages.map((m, mIdx) => (mIdx === optIdx ? replaced : m)),
        };
      }
    }

    const updatedExisting = isIncoming
      ? t.messages.map((m) => {
          const senderLower = m.senderId.toLowerCase();
          const isMine =
            (meLower && senderLower === meLower) || senderLower === 'me';
          return isMine && !m.seenByPeer
            ? { ...m, seenByPeer: true, seenAt: m.seenAt || nowClock }
            : m;
        })
      : t.messages;

    return {
      ...t,
      unreadCount: !isIncoming || options.isActivelyOpen ? 0 : t.unreadCount + 1,
      messages: [...updatedExisting, confirmedMsg],
    };
  });

  if (matchedIdx >= 0) {
    if (!stateChanged && matchedIdx === 0) return threads;
    const moved = next[matchedIdx];
    const reordered =
      matchedIdx > 0
        ? [moved, ...next.slice(0, matchedIdx), ...next.slice(matchedIdx + 1)]
        : next;
    return reordered;
  }

  const newThread: DirectThread = {
    id: msg.room,
    participantId: inferDmParticipant(
      msg.room,
      options.currentUsername,
      isIncoming ? msg.author : undefined
    ),
    unreadCount: !isIncoming || options.isActivelyOpen ? 0 : 1,
    messages: [confirmedMsg],
  };
  return [newThread, ...threads];
}

export function applyDmReadReceiptEvent(
  threads: DirectThread[],
  options: {
    room: string;
    reader?: string | null;
    currentUsername?: string | null;
    readAtIso?: string;
  }
): DirectThread[] {
  const roomLower = options.room.toLowerCase();
  const meLower = options.currentUsername?.toLowerCase() ?? '';
  const readerLower = options.reader?.trim().toLowerCase() ?? '';
  const rawReadAt = options.readAtIso || new Date().toISOString();
  const readClock = formatClockTime(rawReadAt);
  const readMs = Date.parse(rawReadAt);
  const isSelfRead = Boolean(readerLower && meLower && readerLower === meLower);

  let changed = false;
  const next = threads.map((t) => {
    if (t.id.toLowerCase() !== roomLower) return t;
    if (isSelfRead) {
      if (t.unreadCount === 0 && t.lastReadAt === readClock) return t;
      changed = true;
      return {
        ...t,
        unreadCount: 0,
        lastReadAt: readClock,
      };
    }

    let msgsChanged = false;
    const nextMsgs = t.messages.map((m) => {
      const senderLower = m.senderId.toLowerCase();
      const isMine =
        (meLower && senderLower === meLower) || senderLower === 'me';
      if (!isMine || m.seenByPeer) return m;
      const msgMs = m.createdAtIso ? Date.parse(m.createdAtIso) : Number.NaN;
      if (!Number.isNaN(readMs) && !Number.isNaN(msgMs) && msgMs > readMs + 1000) {
        return m;
      }
      msgsChanged = true;
      return { ...m, seenByPeer: true, seenAt: m.seenAt || readClock };
    });

    if (!msgsChanged && t.lastReadAt === readClock) return t;
    changed = true;
    return {
      ...t,
      lastReadAt: readClock,
      messages: nextMsgs,
    };
  });
  return changed ? next : threads;
}

export function mergeConversationsReadSnapshot(
  existingThreads: DirectThread[],
  conversations: BackendConversation[],
  options: {
    currentUsername: string | null;
    activeDmRoomId?: string | null;
    isViewingActiveDm?: boolean;
    recentlyMarkedReadAtByRoom?: Record<string, number>;
    nowMs?: number;
  }
): { nextThreads: DirectThread[]; changed: boolean } {
  const meLower = options.currentUsername?.toLowerCase() ?? null;
  const nowMs = options.nowMs ?? Date.now();
  const convByRoomLower = new Map(
    conversations.map((c) => [c.room.toLowerCase(), c])
  );
  const activeLower = options.activeDmRoomId?.toLowerCase() ?? '';
  const seenRoomLowers = new Set<string>();
  let changed = false;

  const updatedExisting = existingThreads.map((t) => {
    const roomLower = t.id.toLowerCase();
    seenRoomLowers.add(roomLower);
    const conv = convByRoomLower.get(roomLower);
    const isActivelyOpen = Boolean(
      options.isViewingActiveDm && activeLower && roomLower === activeLower
    );
    const markedAt = options.recentlyMarkedReadAtByRoom?.[roomLower] ?? 0;
    const recentlyMarkedRead = markedAt > 0 && nowMs - markedAt < 6000;

    let nextMessages = t.messages;
    if (conv) {
      const peerLower = (t.participantId || conv.with || '').toLowerCase() || null;
      const peerReadIso = resolvePeerReadIso(conv, peerLower, meLower);
      const peerReadMs = peerReadIso ? Date.parse(peerReadIso) : Number.NaN;

      if (!Number.isNaN(peerReadMs)) {
        let msgsChanged = false;
        const withCursor = nextMessages.map((m) => {
          const senderLower = m.senderId.toLowerCase();
          const isMine =
            (meLower && senderLower === meLower) || senderLower === 'me';
          if (!isMine || m.seenByPeer) return m;
          const msgMs = m.createdAtIso ? Date.parse(m.createdAtIso) : Number.NaN;
          if (!Number.isNaN(msgMs) && peerReadMs >= msgMs) {
            msgsChanged = true;
            return {
              ...m,
              seenByPeer: true,
              seenAt:
                m.seenAt || (peerReadIso ? formatClockTime(peerReadIso) : undefined),
            };
          }
          return m;
        });
        if (msgsChanged) {
          nextMessages = withCursor;
        }
      }

      if (
        conv.lastMessage &&
        (conv.lastMessage.id || conv.lastMessage.body || conv.lastMessage.image)
      ) {
        const stubThread = mapBackendConversationToDmThread(
          conv,
          [],
          options.currentUsername
        );
        const stub = stubThread.messages[0];
        if (stub) {
          const hasId = nextMessages.some((m) => m.id === stub.id);
          const matchingOptimisticIdx = nextMessages.findIndex(
            (m) =>
              m.deliveryStatus === 'sending' &&
              m.senderId.toLowerCase() === stub.senderId.toLowerCase() &&
              isSameOptimisticContent(m, stub)
          );
          if (!hasId && matchingOptimisticIdx >= 0) {
            const opt = nextMessages[matchingOptimisticIdx];
            nextMessages = nextMessages.map((m, idx) =>
              idx === matchingOptimisticIdx
                ? {
                    ...stub,
                    seenByPeer: Boolean(stub.seenByPeer || opt.seenByPeer),
                    seenAt: stub.seenAt || opt.seenAt,
                    deliveryStatus: 'sent' as const,
                  }
                : m
            );
          } else if (!hasId && nextMessages.length === 0) {
            nextMessages = [stub];
          } else if (!hasId) {
            const lastExisting = nextMessages[nextMessages.length - 1];
            const stubMs = stub.createdAtIso ? Date.parse(stub.createdAtIso) : Number.NaN;
            const lastMs = lastExisting?.createdAtIso
              ? Date.parse(lastExisting.createdAtIso)
              : Number.NaN;
            const sameContentRecently =
              lastExisting &&
              lastExisting.senderId.toLowerCase() === stub.senderId.toLowerCase() &&
              isSameOptimisticContent(lastExisting, stub) &&
              (Number.isNaN(stubMs) ||
                Number.isNaN(lastMs) ||
                Math.abs(stubMs - lastMs) < 10_000);
            const shouldAppendStub =
              !sameContentRecently &&
              ((!Number.isNaN(stubMs) && !Number.isNaN(lastMs) && stubMs > lastMs) ||
                (Number.isNaN(stubMs) &&
                  lastExisting &&
                  !isSameOptimisticContent(lastExisting, stub)));
            if (shouldAppendStub) {
              nextMessages = applyPeerReplyReadInference(
                [...nextMessages, stub],
                meLower
              );
            }
          }
        }
      }
    }

    const newest = nextMessages[nextMessages.length - 1];
    const newestIsFromMe = Boolean(
      meLower &&
        newest &&
        (newest.senderId.toLowerCase() === meLower ||
          newest.senderId.toLowerCase() === 'me')
    );

    const serverUnread = conv?.unreadCount ?? t.unreadCount;
    const nextUnreadCount = isActivelyOpen
      ? 0
      : newestIsFromMe
      ? 0
      : recentlyMarkedRead && t.unreadCount === 0
      ? 0
      : serverUnread;

    const nextLastReadAt = conv?.lastReadAt
      ? formatClockTime(conv.lastReadAt)
      : t.lastReadAt;

    if (
      nextUnreadCount !== t.unreadCount ||
      nextLastReadAt !== t.lastReadAt ||
      nextMessages !== t.messages
    ) {
      changed = true;
      return {
        ...t,
        unreadCount: nextUnreadCount,
        lastReadAt: nextLastReadAt,
        messages: nextMessages,
      };
    }
    return t;
  });

  const newThreads: DirectThread[] = [];
  for (const conv of conversations) {
    const roomLower = conv.room.toLowerCase();
    if (seenRoomLowers.has(roomLower)) continue;
    const mapped = mapBackendConversationToDmThread(
      conv,
      [],
      options.currentUsername
    );
    const isActivelyOpen = Boolean(
      options.isViewingActiveDm && activeLower && roomLower === activeLower
    );
    newThreads.push(
      isActivelyOpen ? { ...mapped, unreadCount: 0 } : mapped
    );
    changed = true;
  }

  if (!changed) {
    return { nextThreads: existingThreads, changed: false };
  }
  const combined =
    newThreads.length > 0 ? [...newThreads, ...updatedExisting] : updatedExisting;
  return {
    nextThreads: sortDmThreadsByRecency(combined),
    changed: true,
  };
}

export function isDirectMessageBackendNotification(
  n?: Partial<BackendNotification> | null
): boolean {
  if (!n) return false;
  const rawType = String(n.type || '').trim().toLowerCase();
  const room = String(n.room || n.channel || '').trim().toLowerCase();
  if (rawType === 'dm' || rawType === 'direct_message' || rawType === 'message') {
    return true;
  }
  if (room.startsWith('dm:')) {
    return true;
  }
  return false;
}

export function mapBackendNotification(n: BackendNotification): NotificationItem {
  const rawType = String(n.type || 'like').trim().toLowerCase();
  const type: NotificationItem['type'] =
    rawType === 'reply' || rawType === 'comment'
      ? 'comment'
      : rawType === 'follow'
      ? 'follow'
      : rawType === 'save' || rawType === 'bookmark'
      ? 'save'
      : rawType === 'watch' || rawType === 'watch_party'
      ? 'watch'
      : rawType === 'mention' || rawType === 'chat_mention'
      ? 'mention'
      : rawType === 'badge'
      ? 'badge'
      : rawType === 'streak'
      ? 'streak'
      : rawType === 'admin' || rawType === 'announcement' || rawType === 'system'
      ? 'admin'
      : 'like';

  let message = 'interacted with your studio log';
  let resolvedBadgeLabel: string | undefined;
  if (rawType === 'like') {
    message = `liked your log "${n.postTitle || 'entry'}"`;
  } else if (rawType === 'reply' || rawType === 'comment') {
    message = n.body
      ? `replied "${n.body}" on "${n.postTitle || 'your log'}"`
      : `replied to "${n.postTitle || 'your log'}"`;
  } else if (rawType === 'follow') {
    message = 'started following your studio logs';
  } else if (rawType === 'message' || rawType === 'dm' || rawType === 'direct_message') {
    message = n.body ? `sent you a message: "${n.body}"` : 'sent you a direct message';
  } else if (rawType === 'mention' || rawType === 'chat_mention') {
    message = n.body ? `mentioned you: "${n.body}"` : 'mentioned you in chat';
  } else if (rawType === 'badge') {
    const rawBadge = String(
      n.badgeLabel || n.badgeName || n.badge || n.badgeId || ''
    ).trim();
    const bodyText = String(n.body || '').trim();
    if (rawBadge) {
      resolvedBadgeLabel = rawBadge;
      message = `You've been awarded "${rawBadge}"!`;
    } else if (bodyText) {
      const cleaned = bodyText.replace(/^["']|["']$/g, '');
      resolvedBadgeLabel = cleaned;
      message = /awarded/i.test(bodyText)
        ? bodyText
        : `You've been awarded "${cleaned}"!`;
    } else {
      message = 'You\'ve been awarded a new studio badge!';
    }
  } else if (rawType === 'streak') {
    message = 'celebrated your daily build streak';
  } else if (rawType === 'watch' || rawType === 'watch_party') {
    message = n.body || 'started a Watch Together session';
  } else if (rawType === 'admin' || rawType === 'announcement' || rawType === 'system') {
    message = n.title || n.body || 'sent a studio notification';
  }

  return {
    id: n.id,
    type,
    actorId: n.actor || 'progress',
    ...(n.title ? { title: n.title } : {}),
    message,
    ...((rawType === 'admin' || rawType === 'announcement' || rawType === 'system') &&
    n.title &&
    n.body
      ? { body: n.body }
      : {}),
    ...(resolvedBadgeLabel ? { badgeLabel: resolvedBadgeLabel } : {}),
    isSystem:
      rawType === 'badge' ||
      rawType === 'announcement' ||
      rawType === 'system',
    targetPinId: n.postId || undefined,
    targetRoom: n.room || n.channel || undefined,
    targetMessageId: n.messageId || undefined,
    targetPartyCode: n.partyCode || undefined,
    createdAt: formatRelativeTime(n.time),
    read: Boolean(n.seen),
  };
}

export function makeDmRoomId(usernameA: string, usernameB: string): string {
  return `dm:${[usernameA, usernameB].sort().join(':')}`;
}

export function parsePresenceTimestampMs(value?: string | number | null): number {
  if (value === null || value === undefined || value === '') return Number.NaN;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return Number.NaN;
    return value < 1e12 ? value * 1000 : value;
  }
  const trimmed = String(value).trim();
  if (!trimmed) return Number.NaN;
  if (/^\d+$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num <= 0) return Number.NaN;
    return num < 1e12 ? num * 1000 : num;
  }
  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? Number.NaN : parsed;
}

export function extractBackendLastActive(
  user?: Partial<BackendUser> | null
): string | undefined {
  if (!user) return undefined;
  const candidates: Array<string | number | null | undefined> = [
    user.lastActive,
    user.last_active,
    user.lastSeen,
    user.last_seen,
    user.lastActiveAt,
    user.last_active_at,
    user.lastSeenAt,
    user.last_seen_at,
    user.lastOnline,
    user.last_online,
    user.seenAt,
    user.seen_at,
  ];
  for (const raw of candidates) {
    const ms = parsePresenceTimestampMs(raw);
    if (!Number.isNaN(ms)) {
      return new Date(ms).toISOString();
    }
  }
  return undefined;
}

export function pickNewestTimestamp(
  a?: string | number | null,
  b?: string | number | null
): string | undefined {
  const msA = parsePresenceTimestampMs(a);
  const msB = parsePresenceTimestampMs(b);
  const validA = !Number.isNaN(msA);
  const validB = !Number.isNaN(msB);
  if (validA && validB) {
    return new Date(Math.max(msA, msB)).toISOString();
  }
  if (validA) return new Date(msA).toISOString();
  if (validB) return new Date(msB).toISOString();
  return undefined;
}

export function formatInstagramLastActive(
  maker?: {
    online?: boolean;
    presenceState?: 'online' | 'idle' | 'offline';
    lastActive?: string | number | null;
    statusText?: string;
  } | null,
  nowMs = Date.now()
): string {
  if (!maker) return 'Offline';
  if (maker.online) {
    const statusLower = maker.statusText?.toLowerCase();
    if (maker.presenceState === 'idle' || statusLower === 'idle') return 'Idle';
    return statusLower === 'away' ? 'Away' : 'Active now';
  }
  if (maker.lastActive !== undefined && maker.lastActive !== null && maker.lastActive !== '') {
    const ts = parsePresenceTimestampMs(maker.lastActive);
    if (!Number.isNaN(ts)) {
      const diffMs = Math.max(0, nowMs - ts);
      const mins = Math.floor(diffMs / 60_000);
      const hours = Math.floor(diffMs / 3_600_000);
      const days = Math.floor(diffMs / 86_400_000);
      if (mins < 2) return 'Active just now';
      if (mins < 60) return `Active ${mins}m ago`;
      if (hours < 24) return `Active ${hours}h ago`;
      if (days === 1) return 'Active yesterday';
      return `Active ${days}d ago`;
    }
  }
  const fallbackMatch = maker.statusText?.match(/\b(\d+[mhd]\s+ago|just now)\b/i);
  if (fallbackMatch) {
    return `Active ${fallbackMatch[1].toLowerCase()}`;
  }
  return 'Offline';
}

export type RichMessageSegment =
  | { type: 'text'; text: string }
  | { type: 'mention'; handle: string }
  | { type: 'url'; url: string };

export function parseRichMessageSegments(text: string): RichMessageSegment[] {
  if (!text) return [];
  const tokenRe = /(https?:\/\/[^\s<]+)|(^|[^a-zA-Z0-9_./])@([a-zA-Z0-9_.]{2,20})/g;
  const segments: RichMessageSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const pushText = (chunk: string) => {
    if (!chunk) return;
    const prev = segments[segments.length - 1];
    if (prev && prev.type === 'text') {
      prev.text += chunk;
    } else {
      segments.push({ type: 'text', text: chunk });
    }
  };

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      pushText(text.slice(lastIndex, match.index));
    }

    if (match[1]) {
      const urlRaw = match[1];
      const trimmedUrl = urlRaw.replace(/[),.!?;:]+$/, '');
      const trailing = urlRaw.slice(trimmedUrl.length);
      segments.push({ type: 'url', url: trimmedUrl });
      if (trailing) pushText(trailing);
    } else {
      const prefix = match[2] ?? '';
      if (prefix) pushText(prefix);
      const rawHandle = match[3];
      const cleanHandle = rawHandle.replace(/\.+$/, '');
      const trailingDots = rawHandle.slice(cleanHandle.length);
      if (cleanHandle.length >= 2) {
        segments.push({ type: 'mention', handle: cleanHandle });
        if (trailingDots) pushText(trailingDots);
      } else {
        pushText(`@${rawHandle}`);
      }
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    pushText(text.slice(lastIndex));
  }

  return segments;
}

export function extractHashtags(text: string): string[] {
  if (!text) return [];
  const re = /(?:^|[^a-zA-Z0-9_])#([a-zA-Z][a-zA-Z0-9_-]{1,28})/g;
  const seen = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const clean = match[1].toLowerCase();
    if (!seen.has(clean)) {
      seen.add(clean);
    }
  }
  return Array.from(seen);
}

export type RichPostSegment =
  | RichMessageSegment
  | { type: 'hashtag'; tag: string };

export function parsePostRichSegments(text: string): RichPostSegment[] {
  const baseSegments = parseRichMessageSegments(text);
  const result: RichPostSegment[] = [];
  const hashRe = /(^|[^a-zA-Z0-9_&#])#([a-zA-Z][a-zA-Z0-9_-]{1,28})/g;

  for (const seg of baseSegments) {
    if (seg.type !== 'text') {
      result.push(seg);
      continue;
    }
    let last = 0;
    let match: RegExpExecArray | null;
    hashRe.lastIndex = 0;
    while ((match = hashRe.exec(seg.text)) !== null) {
      if (match.index > last) {
        result.push({ type: 'text', text: seg.text.slice(last, match.index) });
      }
      if (match[1]) {
        result.push({ type: 'text', text: match[1] });
      }
      result.push({ type: 'hashtag', tag: match[2].toLowerCase() });
      last = match.index + match[0].length;
    }
    if (last < seg.text.length) {
      result.push({ type: 'text', text: seg.text.slice(last) });
    }
  }

  return result;
}

export function getActiveMentionQuery(
  text: string,
  cursorPos = text.length
): { query: string; startIndex: number; endIndex: number } | null {
  const uptoCursor = text.slice(0, cursorPos);
  const match = uptoCursor.match(/(?:^|\s)@([a-zA-Z0-9_.]*)$/);
  if (!match) return null;
  const query = match[1] ?? '';
  const atOffset = uptoCursor.lastIndexOf('@');
  if (atOffset < 0) return null;
  return {
    query,
    startIndex: atOffset,
    endIndex: cursorPos,
  };
}

export interface NormalizedRobloxActivity {
  connected: boolean;
  robloxUsername?: string;
  profileUrl?: string;
  avatarUrl?: string;
  state: 'in_game' | 'in_studio' | 'online' | 'offline';
  gameName: string | null;
  gameUrl: string;
  gameIconUrl?: string;
  inlineLabel: string | null;
}

const GENERIC_ROBLOX_LOCATIONS = new Set([
  'website',
  'playing',
  'in game',
  'ingame',
  'studio',
  'in studio',
  'offline',
  'roblox',
  'online',
  'roblox studio',
]);

export function normalizeRobloxPresence(
  data?: {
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
  } | null
): NormalizedRobloxActivity | null {
  if (!data) return null;
  const p = data.presence ?? null;
  const statusLower = (p?.status ?? '').trim().toLowerCase();

  const inGame =
    Boolean(p?.inGame) ||
    p?.userPresenceType === 2 ||
    statusLower === 'ingame' ||
    statusLower === 'in_game' ||
    statusLower === 'playing';
  const inStudio =
    !inGame &&
    (Boolean(p?.inStudio || p?.isInStudio) ||
      p?.userPresenceType === 3 ||
      statusLower === 'instudio' ||
      statusLower === 'in_studio');
  const isOnline =
    !inGame &&
    !inStudio &&
    (Boolean(p?.online || p?.isOnline) ||
      p?.userPresenceType === 1 ||
      statusLower === 'online' ||
      statusLower === 'website');

  const state: NormalizedRobloxActivity['state'] = inGame
    ? 'in_game'
    : inStudio
    ? 'in_studio'
    : isOnline
    ? 'online'
    : 'offline';

  const candidates = [p?.gameName, p?.placeName, p?.lastLocation];
  let specificGame: string | null = null;
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (GENERIC_ROBLOX_LOCATIONS.has(trimmed.toLowerCase())) continue;
    specificGame = trimmed;
    break;
  }

  const rawGameUrl =
    typeof p?.gameUrl === 'string' && /^https?:\/\//i.test(p.gameUrl.trim())
      ? p.gameUrl.trim()
      : null;
  const fallbackPlaceUrl =
    p?.placeId !== undefined && p?.placeId !== null && String(p.placeId).trim() !== ''
      ? `https://www.roblox.com/games/${encodeURIComponent(String(p.placeId).trim())}`
      : null;
  const profileUrl =
    typeof data.profileUrl === 'string' && /^https?:\/\//i.test(data.profileUrl.trim())
      ? data.profileUrl.trim()
      : undefined;

  const gameUrl = rawGameUrl || fallbackPlaceUrl || profileUrl || 'https://www.roblox.com';

  let inlineLabel: string | null = null;
  let gameName: string | null = null;
  if (state === 'in_game') {
    gameName = specificGame;
    inlineLabel = specificGame ? `Playing ${specificGame}` : 'Playing Roblox';
  } else if (state === 'in_studio') {
    gameName = specificGame || 'Roblox Studio';
    inlineLabel = specificGame
      ? `In Roblox Studio — ${specificGame}`
      : 'In Roblox Studio';
  } else if (state === 'online') {
    inlineLabel = 'Online on Roblox';
  }

  return {
    connected: Boolean(data.connected ?? true),
    robloxUsername: data.robloxUsername,
    profileUrl,
    avatarUrl: data.avatarUrl,
    state,
    gameName,
    gameUrl,
    gameIconUrl:
      typeof p?.gameIconUrl === 'string' && p.gameIconUrl.trim()
        ? p.gameIconUrl.trim()
        : undefined,
    inlineLabel,
  };
}

