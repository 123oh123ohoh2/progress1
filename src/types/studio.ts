export type StudioView =
  | 'explore'
  | 'boards'
  | 'watch'
  | 'channels'
  | 'dms'
  | 'notifications'
  | 'profile'
  | 'public-profile';

export type FeedCategory = 'all' | 'following' | 'development' | 'creative' | 'random';

export type ThemeId = 'linen' | 'carbon' | 'nord' | 'matcha' | 'espresso';

export type CardRadiusPreset = 'sharp' | 'soft' | 'round';
export type CardDensityPreset = 'compact' | 'airy';

export interface StudioPreferences {
  theme: ThemeId;
  accentColor: string;
  masonryColumns: 2 | 3 | 4 | 5;
  cardRadius: CardRadiusPreset;
  cardDensity: CardDensityPreset;
  showPromptBanner: boolean;
  showCardCaptions: boolean;
}

export interface MakerProfile {
  id: string;
  backendId?: string;
  name: string;
  handle: string;
  avatarColor: string;
  avatarInitials: string;
  avatarSticker?: string;
  avatarImageUrl?: string;
  role: string;
  bio: string;
  streakDays: number;
  online: boolean;
  statusText: string;
  currentRoom?: string;
  following: boolean;
  followers?: string[];
  followingHandles?: string[];
  followersCount?: number;
  followingCount?: number;
  badges?: string[];
  displayBadge?: string | null;
  joined?: string;
  timezone?: string;
  bannerImage?: string | null;
  spotify?: string | null;
  email?: string | null;
  emailNotifications?: boolean;
  adminRole?: string;
  lastActive?: string;
  spotifyAccount?: { connected?: boolean; displayName?: string };
  robloxAccount?: { connected?: boolean; robloxUsername?: string };
  listeningActivity?: {
    trackName: string;
    artistNames?: string;
    albumArt?: string;
    trackUrl?: string;
    isPlaying: boolean;
  } | null;
}

export interface PinComment {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  text: string;
  stickerUrl?: string;
  createdAt: string;
}

export type PinVisualType = 'image' | 'specimen' | 'sticker';

export type SpecimenVariant =
  | 'palette'
  | 'waveform'
  | 'grid-study'
  | 'type-note'
  | 'pcb-trace'
  | 'shader-field';

export type PostContentBlock =
  | { type: 'heading'; text: string }
  | { type: 'quote'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'image'; src: string; alt?: string }
  | { type: 'video'; src: string }
  | { type: 'embed'; kind: 'youtube' | 'spotify'; src: string };

export interface ProgressPin {
  id: string;
  title: string;
  note: string;
  category: Exclude<FeedCategory, 'all' | 'following'>;
  authorId: string;
  createdAt: string;
  timestampMs: number;
  visualType: PinVisualType;
  imageUrl?: string;
  galleryImages?: string[];
  bodyBlocks?: PostContentBlock[];
  isLivePost?: boolean;
  stickerUrl?: string;
  aspectRatio: '3/4' | '4/3' | '1/1' | '16/10' | '4/5';
  specimenVariant?: SpecimenVariant;
  specimenMeta?: {
    primaryLabel: string;
    secondaryLabel: string;
    swatches?: string[];
    codeLine?: string;
  };
  likes: number;
  likedByMe: boolean;
  saves: number;
  comments: PinComment[];
  tags: string[];
}

export interface SavedBoard {
  id: string;
  name: string;
  description: string;
  pinIds: string[];
  updatedAt: string;
}

export interface ChatReplyRef {
  id: string;
  author: string;
  body: string;
}

export interface ChatSongData {
  id?: string;
  name: string;
  artists: string;
  albumArt?: string;
  previewUrl?: string | null;
  spotifyUrl?: string;
  trackUrl?: string;
}

export interface ChatGameData {
  gameType: 'wyr' | 'word' | 'emoji';
  prompt: string;
  optionA?: string;
  optionB?: string;
}

export type SoloGameId = 'snake' | 'memory' | 'reaction' | 'scramble' | 'typing';

export interface SpotifySearchTrack {
  id?: string;
  name: string;
  artists: string;
  albumArt?: string;
  previewUrl?: string | null;
  spotifyUrl?: string;
  durationMs?: number;
}

export interface ChatSendPayload {
  text: string;
  codeSnippet?: string;
  stickerUrl?: string;
  imageUrl?: string;
  replyTo?: ChatReplyRef | null;
  songData?: ChatSongData;
  gameData?: ChatGameData;
}

export interface ChannelMessage {
  id: string;
  channelId: string;
  authorId: string;
  text: string;
  msgType?: 'text' | 'song' | 'game' | 'join' | 'poll' | 'listentogether';
  stickerUrl?: string;
  imageUrl?: string;
  replyTo?: ChatReplyRef | null;
  songData?: ChatSongData;
  gameData?: ChatGameData;
  codeSnippet?: string;
  createdAt: string;
  reactions: { emoji: string; count: number; reacted: boolean }[];
}

export interface ChatChannel {
  id: string;
  slug: string;
  topic: string;
  unreadCount: number;
}

export interface DirectMessage {
  id: string;
  senderId: string;
  text: string;
  msgType?: 'text' | 'song' | 'game' | 'join' | 'poll' | 'listentogether';
  stickerUrl?: string;
  imageUrl?: string;
  replyTo?: ChatReplyRef | null;
  songData?: ChatSongData;
  gameData?: ChatGameData;
  seenByPeer?: boolean;
  seenAt?: string;
  createdAt: string;
}

export interface DirectThread {
  id: string;
  participantId: string;
  unreadCount: number;
  lastReadAt?: string;
  messages: DirectMessage[];
}

export interface WatchSessionItem {
  id: string;
  title: string;
  hostName: string;
  hostHandle: string;
  category: string;
  durationSec: number;
  visualMode: 'terrain' | 'oscilloscope' | 'typography' | 'lattice';
  accentHex: string;
  thumbnailUrl?: string;
}

export interface WatchChatMessage {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  stickerUrl?: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  type: 'like' | 'comment' | 'save' | 'follow' | 'watch';
  actorId: string;
  message: string;
  targetPinId?: string;
  createdAt: string;
  read: boolean;
}
