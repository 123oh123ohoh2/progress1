export type StudioView =
  | 'explore'
  | 'boards'
  | 'watch'
  | 'channels'
  | 'dms'
  | 'notifications'
  | 'profile'
  | 'public-profile'
  | 'admin';

export type FeedCategory = 'all' | 'following' | 'development' | 'creative' | 'random';

export type ThemeId = 'linen' | 'carbon' | 'nord' | 'matcha' | 'espresso' | 'legacy';

export type CardRadiusPreset = 'sharp' | 'soft' | 'round';
export type CardDensityPreset = 'compact' | 'airy';

export interface StudioPreferences {
  theme: ThemeId;
  accentColor: string;
  masonryColumns: 2 | 3 | 4 | 5;
  cardRadius: CardRadiusPreset;
  cardDensity: CardDensityPreset;
  showPromptBanner: boolean;
  showEvent?: boolean;
  showQAPrompt?: boolean;
  showPrompt2?: boolean;
  showCardCaptions: boolean;
  showMoodStatuses: boolean;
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
  presenceState?: 'online' | 'idle' | 'offline';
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
  locked?: boolean;
  banned?: boolean;
  moderationReason?: string;
  lastActive?: string;
  spotifyAccount?: { connected?: boolean; displayName?: string };
  robloxAccount?: { connected?: boolean; robloxUsername?: string };
  robloxActivity?: {
    state: 'in_game' | 'in_studio' | 'online' | 'offline';
    gameName?: string | null;
    gameUrl?: string;
    inlineLabel?: string | null;
  } | null;
  listeningActivity?: {
    trackName: string;
    artistNames?: string;
    albumArt?: string;
    trackUrl?: string;
    isPlaying: boolean;
  } | null;
  watchActivity?: {
    partyCode: string;
    partyTitle: string;
    mediaTitle?: string;
    sourceType?: 'youtube' | 'video' | 'ambient';
    thumbnailUrl?: string;
    isPlaying?: boolean;
  } | null;
  callActivity?: {
    callId: string;
    kind: CallKind;
    label: string;
    isVideo?: boolean;
    isScreenSharing?: boolean;
  } | null;
  customMood?: CustomMoodStatus | null;
}

export interface CustomMoodStatus {
  text: string;
  stickerUrl?: string;
  updatedAt: number;
  expiresAt?: number | null;
}

export interface PinComment {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  text: string;
  stickerUrl?: string;
  imageUrl?: string;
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

export interface WatchInviteData {
  partyCode: string;
  partyTitle: string;
  category?: string;
  mediaTitle?: string;
  sourceType?: WatchMediaSourceType;
  thumbnailUrl?: string;
  hostHandle?: string;
  viewerCount?: number;
}

export type DmTurnGameKind = 'tictactoe' | 'connect4' | 'rps' | 'elevator';

export type RpsChoice = 'rock' | 'paper' | 'scissors';

export interface ElevatorPlayerStatus {
  hp: number;
  maxHp: number;
  battery: number;
  alive: boolean;
  floorsCleared: number;
}

export interface ElevatorGameState {
  floor: number;
  maxFloors: number;
  phase: 'lobby' | 'playing' | 'escaped' | 'failed';
  score: number;
  bestFloor: number;
  lastEvent: string;
  p1: ElevatorPlayerStatus;
  p2: ElevatorPlayerStatus;
}

export interface DmTurnGameState {
  gameId: string;
  kind: DmTurnGameKind;
  player1: string; // handle (lowercase or exact) — X / Red / P1
  player2: string; // handle — O / Amber / P2
  // tictactoe (length 9) or connect4 (length 42: 6 rows x 7 cols, row 0 is top)
  board: (0 | 1 | 2)[];
  nextTurn: 1 | 2;
  winner: 0 | 1 | 2 | 'draw'; // 0 = in progress
  winningCells?: number[];
  moveCount: number;
  // Rock Paper Scissors simultaneous round state
  rpsRound?: number;
  rpsScore1?: number;
  rpsScore2?: number;
  rpsChoice1?: RpsChoice | null;
  rpsChoice2?: RpsChoice | null;
  rpsLastReveal?: {
    round: number;
    choice1: RpsChoice;
    choice2: RpsChoice;
    winner: 1 | 2 | 'draw';
  } | null;
  // Scary Elevator co-op survival horror state
  elevator?: ElevatorGameState;
}

export interface ChatSendPayload {
  text: string;
  codeSnippet?: string;
  stickerUrl?: string;
  imageUrl?: string;
  replyTo?: ChatReplyRef | null;
  songData?: ChatSongData;
  gameData?: ChatGameData;
  watchInvite?: WatchInviteData;
  dmGame?: DmTurnGameState;
  callLog?: CallLogData;
  senderIdOverride?: string;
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
  watchInvite?: WatchInviteData;
  dmGame?: DmTurnGameState;
  callLog?: CallLogData;
  codeSnippet?: string;
  createdAt: string;
  deliveryStatus?: 'sending' | 'sent' | 'failed';
  errorText?: string;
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
  watchInvite?: WatchInviteData;
  dmGame?: DmTurnGameState;
  callLog?: CallLogData;
  seenByPeer?: boolean;
  seenAt?: string;
  deliveryStatus?: 'sending' | 'sent' | 'failed';
  errorText?: string;
  reactions?: { emoji: string; count: number; reacted: boolean }[];
  createdAt: string;
  createdAtIso?: string;
}

export interface DirectThread {
  id: string;
  participantId: string;
  unreadCount: number;
  lastReadAt?: string;
  messages: DirectMessage[];
}

export type WatchMediaSourceType = 'youtube' | 'video' | 'ambient';
export type WatchAmbientMode = 'terrain' | 'oscilloscope' | 'typography' | 'lattice';

export interface WatchSessionItem {
  id: string;
  title: string;
  hostName: string;
  hostHandle: string;
  category: string;
  durationSec: number;
  visualMode: WatchAmbientMode;
  accentHex: string;
  thumbnailUrl?: string;
}

export interface WatchQueueItem {
  id: string;
  title: string;
  sourceType: WatchMediaSourceType;
  sourceUrl?: string;
  youtubeId?: string;
  visualMode?: WatchAmbientMode;
  accentHex?: string;
  thumbnailUrl?: string;
  durationSec: number;
  addedByHandle: string;
  addedByName: string;
  addedAt: number;
}

export interface WatchPlaybackState {
  currentItemId: string | null;
  isPlaying: boolean;
  elapsedSec: number;
  updatedAt: number;
  updatedByHandle: string;
}

export interface WatchParticipant {
  id: string;
  name: string;
  handle: string;
  lastSeenAt: number;
}

export interface WatchParty {
  code: string;
  title: string;
  category: string;
  hostId: string;
  hostName: string;
  hostHandle: string;
  createdAt: number;
  ended?: boolean;
  isDefault?: boolean;
  queue: WatchQueueItem[];
  playback: WatchPlaybackState;
}

export interface WatchChatMessage {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle?: string;
  text: string;
  stickerUrl?: string;
  isSystem?: boolean;
  timestampTagSec?: number;
  deliveryStatus?: 'sending' | 'sent' | 'failed';
  createdAt: string;
}

export type WatchProtocolEvent =
  | {
      type: 'party_upsert';
      eventId: string;
      roomCode: string;
      party: WatchParty;
      ts: number;
    }
  | {
      type: 'party_end';
      eventId: string;
      roomCode: string;
      byHandle: string;
      ts: number;
    }
  | {
      type: 'playback';
      eventId: string;
      roomCode: string;
      playback: WatchPlaybackState;
      ts: number;
    }
  | {
      type: 'queue_add';
      eventId: string;
      roomCode: string;
      item: WatchQueueItem;
      playNow?: boolean;
      ts: number;
    }
  | {
      type: 'queue_remove';
      eventId: string;
      roomCode: string;
      itemId: string;
      byHandle: string;
      ts: number;
    }
  | {
      type: 'queue_move';
      eventId: string;
      roomCode: string;
      itemId: string;
      direction: 'up' | 'down';
      ts: number;
    }
  | {
      type: 'react';
      eventId: string;
      roomCode: string;
      byHandle: string;
      emoji?: string;
      stickerUrl?: string;
      ts: number;
    }
  | {
      type: 'presence';
      eventId: string;
      roomCode: string;
      participant: WatchParticipant;
      leaving?: boolean;
      ts: number;
    }
  | {
      type: 'chat';
      eventId: string;
      roomCode: string;
      message: WatchChatMessage;
      ts: number;
    };

export type CallKind = 'dm' | 'voice';
export type CallStatus = 'calling' | 'ringing' | 'connecting' | 'connected' | 'ended';

export interface VoiceChannelDef {
  id: string;
  slug: string;
  name: string;
  topic: string;
}

export interface CallMediaMeta {
  cameraTrackId?: string;
  cameraStreamId?: string;
  screenTrackId?: string;
  screenStreamId?: string;
}

export interface CallParticipant {
  id: string;
  name: string;
  handle: string;
  muted: boolean;
  deafened: boolean;
  videoEnabled: boolean;
  screenSharing: boolean;
  screenStreamId?: string;
  speaking: boolean;
  lastSeenAt: number;
}

export interface IncomingCall {
  callId: string;
  roomId: string;
  fromId: string;
  fromName: string;
  fromHandle: string;
  kind: CallKind;
  video: boolean;
  label: string;
  receivedAt: number;
}

export interface ActiveCallState {
  callId: string;
  roomId: string;
  kind: CallKind;
  label: string;
  partnerHandle?: string;
  partnerName?: string;
  dmThreadId?: string;
  voiceChannelId?: string;
  status: CallStatus;
  startedAt: number | null;
  muted: boolean;
  deafened: boolean;
  videoEnabled: boolean;
  screenSharing: boolean;
  minimized: boolean;
  mediaNotice?: string | null;
}

export type CallSignalEvent =
  | {
      type: 'invite';
      eventId: string;
      callId: string;
      fromHandle: string;
      fromName: string;
      fromId: string;
      toHandle: string;
      kind: CallKind;
      video: boolean;
      label: string;
      ts: number;
    }
  | {
      type: 'accept';
      eventId: string;
      callId: string;
      fromHandle: string;
      fromName: string;
      ts: number;
    }
  | {
      type: 'decline';
      eventId: string;
      callId: string;
      fromHandle: string;
      reason?: 'declined' | 'busy' | 'missed';
      ts: number;
    }
  | {
      type: 'join';
      eventId: string;
      callId: string;
      kind: CallKind;
      label: string;
      participant: CallParticipant;
      ts: number;
    }
  | {
      type: 'state';
      eventId: string;
      callId: string;
      kind: CallKind;
      label: string;
      participant: CallParticipant;
      mediaMeta?: CallMediaMeta;
      ts: number;
    }
  | {
      type: 'leave';
      eventId: string;
      callId: string;
      fromHandle: string;
      ts: number;
    }
  | {
      type: 'offer';
      eventId: string;
      callId: string;
      fromHandle: string;
      toHandle: string;
      sdp: { type: 'offer'; sdp: string };
      mediaMeta?: CallMediaMeta;
      ts: number;
    }
  | {
      type: 'answer';
      eventId: string;
      callId: string;
      fromHandle: string;
      toHandle: string;
      sdp: { type: 'answer'; sdp: string };
      mediaMeta?: CallMediaMeta;
      ts: number;
    }
  | {
      type: 'ice';
      eventId: string;
      callId: string;
      fromHandle: string;
      toHandle: string;
      candidate: {
        candidate: string;
        sdpMid?: string | null;
        sdpMLineIndex?: number | null;
        usernameFragment?: string | null;
      };
      ts: number;
    };

export type CallLogOutcome = 'missed' | 'declined' | 'cancelled' | 'busy' | 'ended';

export interface CallLogData {
  callId: string;
  outcome: CallLogOutcome;
  video: boolean;
  callerHandle: string;
  callerName: string;
  calleeHandle: string;
  calleeName: string;
  durationSec?: number;
  ts: number;
}

export type StoryBgPreset = 'sunset' | 'carbon' | 'sage' | 'cobalt' | 'plum';

export interface StudioStory {
  id: string;
  authorHandle: string;
  authorName: string;
  authorId?: string;
  imageUrl?: string;
  text?: string;
  stickerUrl?: string;
  bgPreset: StoryBgPreset;
  createdAtMs: number;
  expiresAtMs: number;
}

export interface NotificationItem {
  id: string;
  type:
    | 'like'
    | 'comment'
    | 'save'
    | 'follow'
    | 'watch'
    | 'mention'
    | 'badge'
    | 'streak'
    | 'admin';
  actorId: string;
  title?: string;
  message: string;
  body?: string;
  badgeLabel?: string;
  isSystem?: boolean;
  targetPinId?: string;
  targetRoom?: string;
  targetMessageId?: string;
  targetPartyCode?: string;
  createdAt: string;
  read: boolean;
}
