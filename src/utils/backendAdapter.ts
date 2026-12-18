import { STUDIO_STICKERS } from '../data/stickers';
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
  lastActive?: string;
  last_active?: string;
  lastSeen?: string;
  last_seen?: string;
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

  const status = onlineStatuses[username] || (currentUser?.username === username ? 'online' : 'offline');
  const online = status === 'online' || status === 'idle';
  const isFollowing = Boolean(currentUser?.following?.includes(username));
  const h = hashString(username);

  const badgeLabel =
    user.displayBadge ||
    (user.badges && user.badges.length > 0 ? user.badges[0] : null);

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
    statusText:
      status === 'online' ? 'active now' : status === 'idle' ? 'away' : 'offline',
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
    lastActive: user.lastActive || user.last_active || user.lastSeen || user.last_seen,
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
    tags: post.category ? [category] : ['progress'],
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
    stickerUrl: stickerUrl || comment.image || undefined,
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
  const { cleanText, stickerUrl } = extractStickerFromText(msg.body);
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
    msgType: resolveMessageType(msg.msgType || msg.type, songData, gameData),
    stickerUrl,
    imageUrl: msg.image || undefined,
    replyTo: msg.replyTo || undefined,
    songData,
    gameData,
    createdAt: formatClockTime(msg.time),
    reactions,
  };
}

export function mapBackendConversationToDmThread(
  conv: BackendConversation,
  messages: BackendChatMessage[] = [],
  currentUsername?: string | null
): DirectThread {
  const meLower = currentUsername?.toLowerCase() ?? null;
  const peerLower = conv.with?.toLowerCase() ?? null;
  const peerReadIso =
    conv.peerLastReadAt ||
    (peerLower && conv.lastReadBy
      ? Object.entries(conv.lastReadBy).find(([u]) => u.toLowerCase() === peerLower)?.[1]
      : undefined);
  const peerReadMs = peerReadIso ? Date.parse(peerReadIso) : Number.NaN;

  const mappedMessages: DirectMessage[] = messages.map((m) => {
    const { cleanText, stickerUrl } = extractStickerFromText(m.body);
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
      !Number.isNaN(peerReadMs) &&
      !Number.isNaN(msgMs) &&
      peerReadMs >= msgMs;
    const rawSeenAt = m.seenAt || m.readAt || (seenByCursor ? peerReadIso : undefined);
    return {
      id: m.id,
      senderId: m.author,
      text: cleanText,
      msgType: resolveMessageType(m.msgType || m.type, songData, gameData),
      stickerUrl,
      imageUrl: m.image || undefined,
      replyTo: m.replyTo || undefined,
      songData,
      gameData,
      seenByPeer: Boolean(m.seen || m.isRead || m.read || readByOthers || seenByCursor),
      seenAt: rawSeenAt ? formatClockTime(rawSeenAt) : undefined,
      createdAt: formatClockTime(m.time),
    };
  });

  if (mappedMessages.length === 0 && conv.lastMessage) {
    const { cleanText, stickerUrl } = extractStickerFromText(conv.lastMessage.body);
    mappedMessages.push({
      id: conv.lastMessage.id || `last-${conv.room}`,
      senderId: conv.lastMessage.author || conv.with,
      text: cleanText,
      stickerUrl,
      imageUrl: conv.lastMessage.image || undefined,
      createdAt: formatClockTime(conv.lastMessage.time),
    });
  }

  return {
    id: conv.room,
    participantId: conv.with,
    unreadCount: conv.unreadCount ?? 0,
    lastReadAt: conv.lastReadAt ? formatClockTime(conv.lastReadAt) : undefined,
    messages: mappedMessages,
  };
}

export function mergeDmThreadReadState(
  existing: DirectThread | undefined,
  incoming: DirectThread
): DirectThread {
  if (!existing) return incoming;
  const existingById = new Map(existing.messages.map((m) => [m.id, m]));
  const mergedMessages = incoming.messages.map((m) => {
    const prev = existingById.get(m.id);
    if (!prev) return m;
    const seenByPeer = Boolean(m.seenByPeer || prev.seenByPeer);
    return {
      ...m,
      seenByPeer,
      seenAt: m.seenAt || prev.seenAt,
    };
  });
  return {
    ...incoming,
    lastReadAt: incoming.lastReadAt || existing.lastReadAt,
    messages: mergedMessages,
  };
}

export function mapBackendNotification(n: BackendNotification): NotificationItem {
  const rawType = n.type || 'like';
  const type: NotificationItem['type'] =
    rawType === 'reply' || rawType === 'comment'
      ? 'comment'
      : rawType === 'follow'
      ? 'follow'
      : rawType === 'save'
      ? 'save'
      : 'like';

  let message = 'interacted with your studio log';
  if (rawType === 'like') {
    message = `liked your log "${n.postTitle || 'entry'}"`;
  } else if (rawType === 'reply' || rawType === 'comment') {
    message = n.body
      ? `replied "${n.body}" on "${n.postTitle || 'your log'}"`
      : `replied to "${n.postTitle || 'your log'}"`;
  } else if (rawType === 'follow') {
    message = 'started following your studio logs';
  } else if (rawType === 'message') {
    message = n.body ? `sent you a message: "${n.body}"` : 'sent you a direct message';
  } else if (rawType === 'mention') {
    message = n.body ? `mentioned you: "${n.body}"` : 'mentioned you in chat';
  } else if (rawType === 'badge') {
    message = 'awarded you a new studio badge';
  } else if (rawType === 'streak') {
    message = 'celebrated your daily build streak';
  }

  return {
    id: n.id,
    type,
    actorId: n.actor || 'progress',
    message,
    targetPinId: n.postId,
    createdAt: formatRelativeTime(n.time),
    read: Boolean(n.seen),
  };
}

export function makeDmRoomId(usernameA: string, usernameB: string): string {
  return `dm:${[usernameA, usernameB].sort().join(':')}`;
}

export function formatInstagramLastActive(
  maker?: { online?: boolean; lastActive?: string; statusText?: string } | null,
  nowMs = Date.now()
): string {
  if (!maker) return 'Offline';
  if (maker.online) {
    return maker.statusText?.toLowerCase() === 'away' ? 'Away' : 'Active now';
  }
  if (maker.lastActive) {
    const ts = new Date(maker.lastActive).getTime();
    if (!Number.isNaN(ts)) {
      const diffMs = Math.max(0, nowMs - ts);
      const mins = Math.floor(diffMs / 60_000);
      const hours = Math.floor(diffMs / 3_600_000);
      const days = Math.floor(diffMs / 86_400_000);
      if (mins < 2) return 'Active just now';
      if (mins < 60) return `Active ${mins}m ago`;
      if (hours < 24) return `Active ${hours}h ago`;
      if (days === 1) return 'Active yesterday';
      if (days < 7) return `Active ${days}d ago`;
      return 'Offline';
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

