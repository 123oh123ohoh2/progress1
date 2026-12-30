import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Bell,
  Bookmark,
  Command,
  ExternalLink,
  Hash,
  Lock,
  Menu,
  MessageSquare,
  Palette,
  Search,
  SlidersHorizontal,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { ChunkErrorBoundary } from './components/ChunkErrorBoundary';
import { GuestSignInNotice } from './components/GuestSignInNotice';
import {
  playSendSound,
  playReceiveSound,
  playDmSound,
  playReactionSound,
  playNotificationSound,
  unlockAudioContext,
} from './utils/soundEffects';
import { updateBrowserTabBadge } from './utils/tabBadge';
import { ExploreFeedView, type ActiveVoiceRoomSummary } from './components/ExploreFeedView';
import { LeftSidebar } from './components/LeftSidebar';
import { hasAdminAccess, isOwnerRole } from './components/AdminPanel';
import { MakerAvatar } from './components/MakerAvatar';
import { BADGE_DEFINITIONS } from './components/UserBadges';
import type { ProfileMainTab, ProfileSettingsTab } from './components/ProfileView';
import { RightOnlineRail } from './components/RightOnlineRail';
import { useNetworkStatus } from './hooks/useNetworkStatus';
import { usePostCommentingPresence } from './hooks/usePostCommentingPresence';
import { useVoiceCall } from './hooks/useVoiceCall';
import { useWatchParties } from './hooks/useWatchParties';
import {
  VOICE_CHANNELS,
  encodeCallLog,
  isCallRoomId,
  resolveCallActivityByHandle,
} from './utils/callProtocol';
import { buildRouteUrl, parseLocationRoute } from './utils/deepLinks';
import { normalizeTopicTag } from './utils/listWindowing';
import { loadPublicWorkspaceCache, savePublicWorkspaceCache } from './utils/workspaceCache';

const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const BoardsView = lazy(() =>
  import('./components/BoardsView').then((m) => ({ default: m.BoardsView }))
);
const ChannelsView = lazy(() =>
  import('./components/ChannelsView').then((m) => ({ default: m.ChannelsView }))
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const ComposePinModal = lazy(() =>
  import('./components/ComposePinModal').then((m) => ({ default: m.ComposePinModal }))
);
const CustomizerDrawer = lazy(() =>
  import('./components/CustomizerDrawer').then((m) => ({ default: m.CustomizerDrawer }))
);
const DailyPromptThreadModal = lazy(() =>
  import('./components/DailyPromptThreadModal').then((m) => ({
    default: m.DailyPromptThreadModal,
  }))
);
const DirectMessagesView = lazy(() =>
  import('./components/DirectMessagesView').then((m) => ({
    default: m.DirectMessagesView,
  }))
);
const MoodStatusModal = lazy(() =>
  import('./components/MoodStatusPicker').then((m) => ({ default: m.MoodStatusModal }))
);
const NotificationsView = lazy(() =>
  import('./components/NotificationsView').then((m) => ({ default: m.NotificationsView }))
);
const PinDetailModal = lazy(() =>
  import('./components/PinDetailModal').then((m) => ({ default: m.PinDetailModal }))
);
const AdminPageView = lazy(() =>
  import('./components/AdminPageView').then((m) => ({ default: m.AdminPageView }))
);
const ReportModal = lazy(() =>
  import('./components/ReportModal').then((m) => ({ default: m.ReportModal }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const PublicProfileView = lazy(() =>
  import('./components/PublicProfileView').then((m) => ({ default: m.PublicProfileView }))
);
const StoryComposerModal = lazy(() =>
  import('./components/StoryComposerModal').then((m) => ({ default: m.StoryComposerModal }))
);
const StoryViewerModal = lazy(() =>
  import('./components/StoryViewerModal').then((m) => ({ default: m.StoryViewerModal }))
);
const SpotifyListenMiniPlayer = lazy(() =>
  import('./components/SpotifyListenMiniPlayer').then((m) => ({
    default: m.SpotifyListenMiniPlayer,
  }))
);
const CallOverlay = lazy(() =>
  import('./components/CallOverlay').then((m) => ({ default: m.CallOverlay }))
);
const WatchMiniPlayer = lazy(() =>
  import('./components/WatchMiniPlayer').then((m) => ({ default: m.WatchMiniPlayer }))
);
const WatchTogetherView = lazy(() =>
  import('./components/WatchTogetherView').then((m) => ({ default: m.WatchTogetherView }))
);

const LISTEN_SESSION_CHANGED_EVENT = 'progress:listen-session-changed';
import { encodeDmGame } from './utils/dmGames';
import {
  advanceDmStreak,
  loadDmStreaks,
  reconcileDmStreakFromMessages,
  type DmStreakMap,
  type DmStreakSide,
} from './utils/dmStreaks';
import {
  DEFAULT_WATCH_PARTY_CODE,
  WATCH_LOBBY_ROOM,
  buildWatchRoomId,
  encodeWatchInvite,
  normalizeRoomCode,
  resolveWatchActivityByHandle,
} from './utils/watchParty';
import {
  loadMoodStatuses,
  saveMoodStatus,
  subscribeMoodStatuses,
  type MoodStatusMap,
} from './utils/moodStatus';
import {
  STORY_TTL_MS,
  STUDIO_STORIES_ROOM,
  buildFriendsStripOrder,
  encodePromptConfigEvent,
  encodeStoryDeleteEvent,
  encodeStoryEvent,
  groupStoriesByAuthor,
  loadDeletedStoryIds,
  loadGlobalPromptConfig,
  loadLocalStories,
  loadViewedStoryIds,
  reconcilePromptConfigMessages,
  reconcileStoryMessages,
  saveGlobalPromptConfig,
  saveLocalStories,
  saveViewedStoryIds,
  type GlobalPromptConfig,
} from './utils/stories';
import {
  APPEAL_FORM_URL,
  EVERYONE_NOTIFY_COOLDOWN_MS,
  decodeAdminNotifyMessage,
  encodeAdminNotifyEvent,
  encodeAdminStateEvent,
  encodeReportStatusEvent,
  encodeUserReportEvent,
  isNotifyTargetedToHandle,
  loadAdminNotifyLog,
  loadDismissedAnnouncementId,
  loadGlobalAdminState,
  loadNotifyEveryoneCooldowns,
  loadSeenAdminNotifyIds,
  loadUserReports,
  mapAdminNotifyToNotificationItem,
  mergeGlobalAdminState,
  normalizeHandleKey,
  normalizeHintColor,
  reconcileAdminStateMessages,
  reconcileUserReportMessages,
  saveAdminNotifyLog,
  saveDismissedAnnouncementId,
  saveGlobalAdminState,
  saveNotifyEveryoneCooldown,
  saveSeenAdminNotifyIds,
  saveUserReports,
  type AdminNotifyPayload,
  type AnnouncementTone,
  type GlobalAdminState,
  type ReportStatus,
  type ReportTargetType,
  type UserReport,
} from './utils/adminSuite';
import {
  banBackendUser,
  createChatWebSocket,
  createLiveComment,
  createLivePost,
  deleteLiveAccount,
  deleteLivePost,
  fetchBackendChatReports,
  fetchBackendMaintenance,
  fetchConversations,
  fetchListenSessions,
  fetchLiveWorkspace,
  fetchMe,
  fetchPublicWorkspace,
  fetchPostComments,
  fetchPostDetail,
  fetchRobloxPresence,
  fetchRoomMessages,
  fetchSpotifyNowPlaying,
  fetchUserByIdOrUsername,
  getAuthToken,
  markAllNotificationsSeen,
  markRoomRead,
  reactChatMessage,
  sendChatMessageRest,
  setAuthToken,
  setBackendMaintenance,
  submitBackendChatReport,
  syncMeToListenSession,
  toggleBackendUserLock,
  toggleBookmarkLivePost,
  toggleFollowLiveUser,
  toggleLikeLivePost,
  unbanBackendUser,
  updateBackendChatReport,
  updateLiveProfile,
  uploadImageDataUrl,
  type BackendChatReport,
  type ListenSession,
} from './services/progressApi';
import {
  appendOptimisticDmMessage,
  applyDmReadReceiptEvent,
  buildSafeRichPostHtml,
  encodeStickerMessage,
  isDirectMessageBackendNotification,
  makeDmRoomId,
  mapBackendCommentToPinComment,
  mapBackendConversationToDmThread,
  mapBackendMessageToChannelMessage,
  mapBackendNotification,
  mapBackendPostToPin,
  formatClockTime,
  mapBackendRoomToChannel,
  mapBackendUserToMaker,
  markOptimisticDmMessageFailed,
  mergeConversationsReadSnapshot,
  mergeDmThreadReadState,
  normalizePresenceStatus,
  normalizeRobloxPresence,
  parsePresenceTimestampMs,
  pickNewestTimestamp,
  reconcileIncomingDmMessage,
  removeDmMessage,
  retryOptimisticDmMessage,
  sortDmThreadsByRecency,
  toggleMessageReactionList,
  type BackendChatMessage,
  type BackendNotification,
  type BackendUser,
} from './utils/backendAdapter';
import {
  CURRENT_USER_ID,
  DAILY_PROMPT,
  DEFAULT_PREFERENCES,
  SEED_BOARDS,
  SEED_CHANNELS,
  SEED_CHANNEL_MESSAGES,
  SEED_DM_THREADS,
  SEED_MAKERS,
  SEED_NOTIFICATIONS,
  SEED_PINS,
  SEED_WATCH_CHAT,
  SEED_WATCH_SESSIONS,
  STUDIO_THEMES,
} from './data/seedData';
import type {
  ChannelMessage,
  ChatChannel,
  ChatSendPayload,
  DirectThread,
  FeedCategory,
  MakerProfile,
  NotificationItem,
  ProgressPin,
  SavedBoard,
  StoryBgPreset,
  StudioPreferences,
  StudioStory,
  StudioView,
  ThemeId,
  WatchChatMessage,
} from './types/studio';
import {
  countUnreadDirectMessages,
  countUnreadNotifications,
  getRelationshipStatus,
  togglePinSavedInBoard,
} from './utils/studioLogic';

const STORAGE_KEY = 'progress_studio_v1_state';
const PREFS_STORAGE_KEY = 'progress_studio_preferences_v1';

function loadSavedPreferences(fallbackPrefs?: Partial<StudioPreferences>): StudioPreferences {
  let storedPrefs: Partial<StudioPreferences> = {};
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw) {
      storedPrefs = JSON.parse(raw) as Partial<StudioPreferences>;
    }
  } catch {
    // Ignore parse error
  }
  const globalCfg = loadGlobalPromptConfig();
  return {
    ...DEFAULT_PREFERENCES,
    ...(fallbackPrefs ?? {}),
    ...storedPrefs,
    ...(globalCfg && typeof globalCfg.showEvent === 'boolean'
      ? { showEvent: globalCfg.showEvent }
      : {}),
    ...(globalCfg && typeof globalCfg.showQAPrompt === 'boolean'
      ? { showQAPrompt: globalCfg.showQAPrompt }
      : {}),
    ...(globalCfg && typeof globalCfg.showPrompt2 === 'boolean'
      ? { showPrompt2: globalCfg.showPrompt2 }
      : {}),
    ...(globalCfg && typeof globalCfg.showPromptBanner === 'boolean'
      ? { showPromptBanner: globalCfg.showPromptBanner }
      : {}),
  };
}

const GUEST_MAKER: MakerProfile = {
  id: '__guest__',
  name: 'Guest',
  handle: 'guest',
  avatarColor: '#6366F1',
  avatarInitials: 'G',
  role: 'Guest',
  bio: 'Browsing the live site without an account. Sign in to post, chat, send DMs, and save bookmarks.',
  streakDays: 0,
  online: false,
  presenceState: 'offline',
  statusText: 'browsing live',
  following: false,
};

interface PersistedState {
  preferences: StudioPreferences;
  pins: ProgressPin[];
  boards: SavedBoard[];
  makers: MakerProfile[];
  channels: ChatChannel[];
  channelMessages: ChannelMessage[];
  dmThreads: DirectThread[];
  watchChat: WatchChatMessage[];
  notifications: NotificationItem[];
}

function loadInitialState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      const seedMakerMap = Object.fromEntries(SEED_MAKERS.map((m) => [m.id, m]));
      const hydratedMakers = (parsed.makers ?? SEED_MAKERS).map((m) => ({
        ...seedMakerMap[m.id],
        ...m,
        avatarSticker: m.avatarSticker ?? seedMakerMap[m.id]?.avatarSticker,
      }));
      const cachedPins = parsed.pins ?? SEED_PINS;
      const existingPinIds = new Set(cachedPins.map((p) => p.id));
      const newSeedPins = SEED_PINS.filter((p) => !existingPinIds.has(p.id));

      return {
        preferences: loadSavedPreferences(parsed.preferences),
        pins: [...cachedPins, ...newSeedPins],
        boards: parsed.boards ?? SEED_BOARDS,
        makers: hydratedMakers,
        channels: parsed.channels ?? SEED_CHANNELS,
        channelMessages: parsed.channelMessages ?? SEED_CHANNEL_MESSAGES,
        dmThreads: parsed.dmThreads ?? SEED_DM_THREADS,
        watchChat: parsed.watchChat ?? SEED_WATCH_CHAT,
        notifications: parsed.notifications ?? SEED_NOTIFICATIONS,
      };
    }
  } catch {
    // Fallback cleanly to deterministic seed state
  }

  return {
    preferences: loadSavedPreferences(),
    pins: SEED_PINS,
    boards: SEED_BOARDS,
    makers: SEED_MAKERS,
    channels: SEED_CHANNELS,
    channelMessages: SEED_CHANNEL_MESSAGES,
    dmThreads: SEED_DM_THREADS,
    watchChat: SEED_WATCH_CHAT,
    notifications: SEED_NOTIFICATIONS,
  };
}

export default function App() {
  const [preferences, setPreferences] = useState<StudioPreferences>(() =>
    loadSavedPreferences()
  );
  const [pins, setPins] = useState<ProgressPin[]>([]);
  const pinsRef = useRef<ProgressPin[]>(pins);
  pinsRef.current = pins;
  const [boards, setBoards] = useState<SavedBoard[]>([]);
  const [makers, setMakers] = useState<MakerProfile[]>([]);
  const [listeningByUser, setListeningByUser] = useState<
    Record<string, NonNullable<MakerProfile['listeningActivity']>>
  >({});
  const [robloxByUser, setRobloxByUser] = useState<
    Record<string, NonNullable<MakerProfile['robloxActivity']>>
  >({});
  const [channels, setChannels] = useState<ChatChannel[]>([]);
  const [channelMessages, setChannelMessages] = useState<ChannelMessage[]>([]);
  const [dmThreads, setDmThreads] = useState<DirectThread[]>([]);
  const dmThreadsRef = useRef<DirectThread[]>(dmThreads);
  useEffect(() => {
    dmThreadsRef.current = dmThreads;
  }, [dmThreads]);
  const [dmStreaks, setDmStreaks] = useState<DmStreakMap>(() => loadDmStreaks());
  const dmStreaksRef = useRef<DmStreakMap>(dmStreaks);
  useEffect(() => {
    dmStreaksRef.current = dmStreaks;
  }, [dmStreaks]);
  const [watchChat, setWatchChat] = useState<WatchChatMessage[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const isBrowserOnline = useNetworkStatus();
  const [liveLoadError, setLiveLoadError] = useState<boolean>(false);
  const [activeView, setActiveView] = useState<StudioView>('explore');
  const [activeCategory, setActiveCategory] = useState<FeedCategory>('all');
  const [activeTopic, setActiveTopic] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activePinId, setActivePinId] = useState<string | null>(null);
  const [activeDmThreadId, setActiveDmThreadId] = useState<string>('');
  const [selectedVoiceChannelId, setSelectedVoiceChannelId] = useState<string | null>(null);
  const [selectedMakerId, setSelectedMakerId] = useState<string | null>(null);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerPromptContext, setComposerPromptContext] = useState<string | null>(null);
  const [promptThreadOpen, setPromptThreadOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const routeBootstrappedRef = useRef(false);
  const isHandlingPopStateRef = useRef(false);
  const pendingDeepLinkRef = useRef<{
    pinId?: string;
    dmHandle?: string;
    channelId?: string;
  }>({});
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileOnlineOpen, setMobileOnlineOpen] = useState(false);
  const [desktopRailOpen, setDesktopRailOpen] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('studio_online_rail_open') !== 'false';
    } catch {
      return true;
    }
  });
  const desktopRailOpenRef = useRef(desktopRailOpen);
  desktopRailOpenRef.current = desktopRailOpen;
  const immersiveAutoHidRailRef = useRef(false);
  const wasImmersiveViewRef = useRef(false);

  const setDesktopRailVisibility = (open: boolean) => {
    immersiveAutoHidRailRef.current = false;
    setDesktopRailOpen(open);
    try {
      window.localStorage.setItem('studio_online_rail_open', String(open));
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    const isImmersive =
      activeView === 'dms' || activeView === 'channels' || activeView === 'watch';
    if (isImmersive && !wasImmersiveViewRef.current) {
      if (desktopRailOpenRef.current) {
        immersiveAutoHidRailRef.current = true;
        setDesktopRailOpen(false);
      }
    } else if (!isImmersive && wasImmersiveViewRef.current) {
      if (immersiveAutoHidRailRef.current) {
        immersiveAutoHidRailRef.current = false;
        setDesktopRailOpen(true);
      }
    }
    wasImmersiveViewRef.current = isImmersive;
  }, [activeView]);
  const [toastText, setToastText] = useState<string | null>(null);
  const [publicProfileHandle, setPublicProfileHandle] = useState<string | null>(null);
  const [previousView, setPreviousView] = useState<StudioView>('explore');
  const [profileInitialTab, setProfileInitialTab] = useState<ProfileMainTab | undefined>(
    undefined
  );
  const [profileInitialSettingsTab, setProfileInitialSettingsTab] = useState<
    ProfileSettingsTab | undefined
  >(undefined);

  const handleUpdateProfile = async (updates: Partial<MakerProfile>) => {
    if (!requireAuth('edit your profile')) return;
    setMakers((prev) =>
      prev.map((m) =>
        m.id === (liveUser ? liveUser.username : CURRENT_USER_ID) ||
        (liveUser && m.handle === liveUser.username)
          ? { ...m, ...updates }
          : m
      )
    );
    if (!liveUser) return;
    if (updates.robloxAccount !== undefined || updates.spotifyAccount !== undefined) {
      setLiveUser((prev) =>
        prev
          ? {
              ...prev,
              ...(updates.robloxAccount !== undefined
                ? { robloxAccount: updates.robloxAccount }
                : {}),
              ...(updates.spotifyAccount !== undefined
                ? { spotifyAccount: updates.spotifyAccount }
                : {}),
            }
          : prev
      );
    }
    const apiPayload: Record<string, unknown> = {};
    if (updates.name !== undefined) apiPayload.name = updates.name;
    if (updates.bio !== undefined) apiPayload.bio = updates.bio;
    if (updates.timezone !== undefined) apiPayload.timezone = updates.timezone;
    if (updates.spotify !== undefined) apiPayload.spotify = updates.spotify;
    if (updates.bannerImage !== undefined) apiPayload.bannerImage = updates.bannerImage;
    if (updates.email !== undefined) apiPayload.email = updates.email;
    if (updates.emailNotifications !== undefined) {
      apiPayload.emailNotifications = updates.emailNotifications;
    }
    if (updates.displayBadge !== undefined) apiPayload.displayBadge = updates.displayBadge;
    if (updates.avatarImageUrl !== undefined) apiPayload.avatar = updates.avatarImageUrl;

    if (Object.keys(apiPayload).length > 0) {
      const res = await updateLiveProfile(liveUser.id, apiPayload);
      if (res.ok && res.data) {
        setLiveUser(res.data);
      }
    }
  };

  const [liveUser, setLiveUser] = useState<BackendUser | null>(null);
  const [savedLiveUser, setSavedLiveUser] = useState<BackendUser | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [liveLoading, setLiveLoading] = useState<boolean>(true);
  const globalPromptConfigRef = useRef<GlobalPromptConfig | null>(loadGlobalPromptConfig());
  const [liveDailyPrompt, setLiveDailyPrompt] = useState<string | null>(() => {
    const saved = loadGlobalPromptConfig();
    return saved?.dailyPrompt !== undefined ? saved.dailyPrompt : null;
  });
  const [adminState, setAdminState] = useState<GlobalAdminState>(() =>
    loadGlobalAdminState()
  );
  const adminStateRef = useRef<GlobalAdminState>(adminState);
  useEffect(() => {
    adminStateRef.current = adminState;
  }, [adminState]);
  const [sentAdminNotifs, setSentAdminNotifs] = useState<AdminNotifyPayload[]>(() =>
    loadAdminNotifyLog()
  );
  const seenAdminNotifyIdsRef = useRef<Set<string>>(loadSeenAdminNotifyIds());
  const [reports, setReports] = useState<UserReport[]>(() => loadUserReports());
  const [reportsLoading, setReportsLoading] = useState(false);
  const reportsRef = useRef<UserReport[]>(reports);
  useEffect(() => {
    reportsRef.current = reports;
  }, [reports]);
  const [everyoneCooldowns, setEveryoneCooldowns] = useState<Record<string, number>>(() =>
    loadNotifyEveryoneCooldowns()
  );
  const [dismissedAnnouncementId, setDismissedAnnouncementId] = useState<string | null>(
    () => loadDismissedAnnouncementId()
  );
  const [reportTarget, setReportTarget] = useState<{
    targetType: ReportTargetType;
    targetId: string;
    targetLabel: string;
    targetHandle?: string;
  } | null>(null);
  const [toastBanner, setToastBanner] = useState<{
    id: number;
    header: string;
    body?: string;
    kind: 'info' | 'badge' | 'notify';
    isSystem?: boolean;
    actorHandle?: string;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [activeLiveChannelId, setActiveLiveChannelId] = useState<string>('global');
  const [activeWatchRoomCode, setActiveWatchRoomCode] = useState<string>(DEFAULT_WATCH_PARTY_CODE);
  const [pendingWatchInviteCode, setPendingWatchInviteCode] = useState<string | null>(null);
  const [watchPopoutEligible, setWatchPopoutEligible] = useState(false);
  const [watchMuted, setWatchMuted] = useState(false);
  const [watchVolume, setWatchVolume] = useState(0.85);
  const [activeListenSession, setActiveListenSession] = useState<ListenSession | null>(null);
  const [dismissedListenSessionIds, setDismissedListenSessionIds] = useState<string[]>([]);
  const [listenMiniSyncing, setListenMiniSyncing] = useState(false);
  const [typingByRoom, setTypingByRoom] = useState<Record<string, string[]>>({});
  const [moodStatuses, setMoodStatuses] = useState<MoodStatusMap>(() => loadMoodStatuses());
  const [moodModalOpen, setMoodModalOpen] = useState(false);
  const [stories, setStories] = useState<StudioStory[]>(() => loadLocalStories());
  const deletedStoryIdsRef = useRef<Set<string>>(loadDeletedStoryIds());
  const [viewedStoryIds, setViewedStoryIds] = useState<Record<string, number>>(() =>
    loadViewedStoryIds()
  );
  const [storyComposerOpen, setStoryComposerOpen] = useState(false);
  const [storyViewerAuthor, setStoryViewerAuthor] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeMoodStatuses(setMoodStatuses);
    const timer = window.setInterval(() => {
      setMoodStatuses(loadMoodStatuses());
    }, 60_000);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, []);

  const effectiveActiveDmThreadId = useMemo(() => {
    if (dmThreads.length === 0) return activeDmThreadId;
    const found = dmThreads.find(
      (t) => t.id.toLowerCase() === activeDmThreadId.toLowerCase()
    );
    return found ? found.id : dmThreads[0].id;
  }, [dmThreads, activeDmThreadId]);

  const activeDmThreadUnreadCount = useMemo(() => {
    if (!effectiveActiveDmThreadId) return 0;
    return (
      dmThreads.find(
        (t) => t.id.toLowerCase() === effectiveActiveDmThreadId.toLowerCase()
      )?.unreadCount ?? 0
    );
  }, [dmThreads, effectiveActiveDmThreadId]);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const liveUserRef = useRef<BackendUser | null>(null);
  liveUserRef.current = liveUser;
  const activeViewRef = useRef<StudioView>(activeView);
  activeViewRef.current = activeView;
  const activeDmThreadIdRef = useRef<string>(effectiveActiveDmThreadId);
  activeDmThreadIdRef.current = effectiveActiveDmThreadId;
  const recentlyMarkedReadAtRef = useRef<Record<string, number>>({});
  const lastReadDispatchRef = useRef<Record<string, number>>({});
  const pendingSendTimersRef = useRef<Record<string, number>>({});
  const typingTimersRef = useRef<Record<string, number>>({});
  const lastTypingSentRef = useRef<number>(0);
  const watchIngestRef = useRef<(msg: BackendChatMessage) => boolean>(() => false);
  const callIngestRef = useRef<(msg: BackendChatMessage) => boolean>(() => false);
  const openDmRef = useRef<(makerId: string) => void>(() => {});
  const emitCallLogRef = useRef<(log: import('./types/studio').CallLogData, partnerHandle: string) => void>(() => {});

  const quickReceiptTimersRef = useRef<Record<string, number[]>>({});
  const realtimeOnlineUntilRef = useRef<Record<string, number>>({});
  const recentOnlineHoldUntilRef = useRef<Record<string, number>>({});
  const fetchedMissingUsersRef = useRef<Set<string>>(new Set());
  const seenConvMsgIdsRef = useRef<Record<string, string>>({});
  const playedDmSoundMsgIdsRef = useRef<Set<string>>(new Set());
  const dmAlertsSeededRef = useRef<boolean>(false);
  const failedDmPayloadsRef = useRef<Record<string, ChatSendPayload>>({});
  const failedChannelPayloadsRef = useRef<Record<string, ChatSendPayload>>({});

  const triggerIncomingDmAlert = useCallback((msgId?: string | null) => {
    if (msgId) {
      if (playedDmSoundMsgIdsRef.current.has(msgId)) return;
      playedDmSoundMsgIdsRef.current.add(msgId);
      if (playedDmSoundMsgIdsRef.current.size > 500) {
        const first = playedDmSoundMsgIdsRef.current.values().next().value;
        if (first) playedDmSoundMsgIdsRef.current.delete(first);
      }
    }
    playDmSound();
  }, []);

  useEffect(() => {
    const unlock = () => unlockAudioContext();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const hydrateMissingMaker = useCallback((username: string) => {
    const lower = username.trim().toLowerCase();
    if (!lower || fetchedMissingUsersRef.current.has(lower)) return;
    fetchedMissingUsersRef.current.add(lower);
    void fetchUserByIdOrUsername(username.trim()).then((u) => {
      if (!u) return;
      const now = Date.now();
      const mapped = mapBackendUserToMaker(u, liveUserRef.current, {
        [u.username]:
          (realtimeOnlineUntilRef.current[u.username.toLowerCase()] ?? 0) > now
            ? 'online'
            : 'offline',
      });
      setMakers((prev) => {
        if (prev.some((m) => m.handle.toLowerCase() === mapped.handle.toLowerCase())) {
          return prev;
        }
        return [...prev, mapped];
      });
    });
  }, []);

  const markUserRealtimeOnline = useCallback(
    (username?: string | null, activityIso?: string | number | null, holdMs = 15_000) => {
      const clean = (username || '').trim();
      const lower = clean.toLowerCase();
      if (!lower) return;
      const nowMs = Date.now();
      realtimeOnlineUntilRef.current[lower] = Math.max(
        realtimeOnlineUntilRef.current[lower] ?? 0,
        nowMs + holdMs
      );
      recentOnlineHoldUntilRef.current[lower] = Math.max(
        recentOnlineHoldUntilRef.current[lower] ?? 0,
        nowMs + 4500
      );
      const nowIso = new Date(nowMs).toISOString();
      const activityTs = pickNewestTimestamp(nowIso, activityIso) ?? nowIso;

      let matched = false;
      setMakers((prev) => {
        let changed = false;
        const next = prev.map((m) => {
          if (m.id.toLowerCase() !== lower && m.handle.toLowerCase() !== lower) {
            return m;
          }
          matched = true;
          const prevLastMs = m.lastActive ? parsePresenceTimestampMs(m.lastActive) : 0;
          const nextLastActive =
            m.online && m.lastActive && nowMs - prevLastMs < 30_000
              ? m.lastActive
              : pickNewestTimestamp(m.lastActive, activityTs);
          if (
            m.online &&
            m.presenceState === 'online' &&
            m.statusText === 'active now' &&
            m.lastActive === nextLastActive
          ) {
            return m;
          }
          changed = true;
          return {
            ...m,
            online: true,
            presenceState: 'online' as const,
            statusText: 'active now',
            lastActive: nextLastActive,
          };
        });
        return changed ? next : prev;
      });

      if (!matched) {
        const placeholder = mapBackendUserToMaker(
          { id: clean, username: clean },
          liveUserRef.current,
          { [clean]: 'online' }
        );
        setMakers((prev) =>
          prev.some((m) => m.handle.toLowerCase() === lower || m.id.toLowerCase() === lower)
            ? prev
            : [...prev, { ...placeholder, lastActive: activityTs }]
        );
        hydrateMissingMaker(clean);
      }
    },
    [hydrateMissingMaker]
  );

  const applyOnlinePresenceSnapshot = useCallback(
    (
      statuses: Record<string, unknown>,
      extraLastActiveMap: Record<string, string | number> = {}
    ) => {
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const myUsernameLower = liveUserRef.current?.username?.toLowerCase() ?? '';
      const selfActivelyConnected = Boolean(
        myUsernameLower &&
          (!document.hidden ||
            (wsRef.current &&
              (wsRef.current.readyState === WebSocket.OPEN ||
                wsRef.current.readyState === WebSocket.CONNECTING)))
      );

      const statusLowerMap = new Map<string, 'online' | 'idle' | 'offline'>();
      Object.entries(statuses).forEach(([k, v]) => {
        statusLowerMap.set(k.toLowerCase(), normalizePresenceStatus(v));
      });
      const lastActiveLowerMap = new Map<string, string | number>();
      Object.entries(extraLastActiveMap).forEach(([k, v]) => {
        lastActiveLowerMap.set(k.toLowerCase(), v);
      });

      setMakers((prev) => {
        let changed = false;
        const next = prev.map((m) => {
          const idLower = m.id.toLowerCase();
          const handleLower = m.handle.toLowerCase();
          let st: 'online' | 'idle' | 'offline' =
            statusLowerMap.get(handleLower) ?? statusLowerMap.get(idLower) ?? 'offline';

          if (st === 'online' || st === 'idle') {
            recentOnlineHoldUntilRef.current[handleLower] = Math.max(
              recentOnlineHoldUntilRef.current[handleLower] ?? 0,
              nowMs + 4500
            );
          } else {
            const heldRealtime =
              (realtimeOnlineUntilRef.current[handleLower] ?? 0) > nowMs ||
              (realtimeOnlineUntilRef.current[idLower] ?? 0) > nowMs;
            const heldSwitch =
              (recentOnlineHoldUntilRef.current[handleLower] ?? 0) > nowMs ||
              (recentOnlineHoldUntilRef.current[idLower] ?? 0) > nowMs;
            if (heldRealtime || heldSwitch) {
              st = 'online';
            }
          }

          if (
            selfActivelyConnected &&
            (idLower === myUsernameLower || handleLower === myUsernameLower) &&
            st === 'offline'
          ) {
            st = 'online';
          }

          const nextOnline = st === 'online' || st === 'idle';
          const nextPresenceState: 'online' | 'idle' | 'offline' =
            st === 'online' ? 'online' : st === 'idle' ? 'idle' : 'offline';
          const wsLastActive =
            extraLastActiveMap[m.handle] ??
            extraLastActiveMap[m.id] ??
            lastActiveLowerMap.get(handleLower) ??
            lastActiveLowerMap.get(idLower);

          const prevLastMs = m.lastActive ? parsePresenceTimestampMs(m.lastActive) : 0;
          const nextLastActive = nextOnline
            ? m.online && m.lastActive && nowMs - prevLastMs < 30_000
              ? m.lastActive
              : nowIso
            : m.online
            ? pickNewestTimestamp(nowIso, wsLastActive)
            : pickNewestTimestamp(m.lastActive, wsLastActive);

          const keepFallbackStatus =
            !nextOnline &&
            !nextLastActive &&
            /\b(\d+[mhd]\s+ago|just now)\b/i.test(m.statusText || '');
          const nextStatusText =
            st === 'online'
              ? 'active now'
              : st === 'idle'
              ? 'idle'
              : keepFallbackStatus
              ? m.statusText
              : 'offline';

          if (
            m.online === nextOnline &&
            m.presenceState === nextPresenceState &&
            m.lastActive === nextLastActive &&
            m.statusText === nextStatusText
          ) {
            return m;
          }

          changed = true;
          return {
            ...m,
            online: nextOnline,
            presenceState: nextPresenceState,
            lastActive: nextLastActive,
            statusText: nextStatusText,
          };
        });
        return changed ? next : prev;
      });
    },
    []
  );

  const markActiveDmRead = useCallback(
    (targetRoom: string, sendWsRead = true, force = false) => {
      if (!targetRoom) return;
      const roomLower = targetRoom.toLowerCase();
      const myUsername = liveUserRef.current?.username;
      recentlyMarkedReadAtRef.current[roomLower] = Date.now();
      setDmThreads((prev) => {
        let changed = false;
        const next = prev.map((t) => {
          if (t.id.toLowerCase() === roomLower && t.unreadCount !== 0) {
            changed = true;
            return { ...t, unreadCount: 0 };
          }
          return t;
        });
        return changed ? next : prev;
      });
      if (!myUsername) return;
      const lastSentAt = lastReadDispatchRef.current[roomLower] ?? 0;
      if (!force && Date.now() - lastSentAt < 600) return;
      lastReadDispatchRef.current[roomLower] = Date.now();
      void markRoomRead(targetRoom, myUsername);
      const ws = wsRef.current;
      if (sendWsRead && ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'read', room: targetRoom, username: myUsername }));
      }
    },
    []
  );

  const markActiveDmReadRef = useRef(markActiveDmRead);
  markActiveDmReadRef.current = markActiveDmRead;

  const scheduleQuickReceiptSync = useCallback(
    (targetRoom: string) => {
      const myUser = liveUserRef.current?.username;
      if (myUser) {
        markUserRealtimeOnline(myUser);
      }
      const roomLower = targetRoom.toLowerCase();
      (quickReceiptTimersRef.current[roomLower] || []).forEach((id) =>
        window.clearTimeout(id)
      );
      const delays = [250, 700, 1500];
      quickReceiptTimersRef.current[roomLower] = delays.map((ms) =>
        window.setTimeout(async () => {
          const user = liveUserRef.current;
          if (!user || document.hidden) return;
          const currentThread = dmThreadsRef.current.find(
            (t) => t.id.toLowerCase() === roomLower
          );
          const latest = currentThread?.messages[currentThread.messages.length - 1];
          const myLower = user.username.toLowerCase();
          if (
            !latest ||
            (latest.senderId.toLowerCase() !== myLower &&
              latest.senderId.toLowerCase() !== 'me') ||
            latest.seenByPeer
          ) {
            return;
          }
          try {
            const [convs, msgs] = await Promise.all([
              fetchConversations(),
              fetchRoomMessages(targetRoom, 25),
            ]);
            const matchingConv = convs.find(
              (c) => c.room.toLowerCase() === roomLower
            );
            const participant =
              matchingConv?.with ||
              targetRoom
                .replace(/^dm:/i, '')
                .split(':')
                .find((p) => p.toLowerCase() !== myLower) ||
              '';
            const hydrated = mapBackendConversationToDmThread(
              matchingConv ?? { room: targetRoom, with: participant },
              msgs,
              user.username
            );
            setDmThreads((prev) =>
              sortDmThreadsByRecency(
                prev.map((t) =>
                  t.id.toLowerCase() === roomLower
                    ? mergeDmThreadReadState(t, {
                        ...hydrated,
                        participantId: t.participantId || hydrated.participantId,
                        unreadCount:
                          activeViewRef.current === 'dms' &&
                          activeDmThreadIdRef.current.toLowerCase() === roomLower &&
                          !document.hidden
                            ? 0
                            : t.unreadCount,
                      })
                    : t
                )
              )
            );
          } catch {
            // Ignore transient quick-sync errors
          }
        }, ms)
      );
    },
    [markUserRealtimeOnline]
  );

  useEffect(() => {
    if (activeView !== 'dms' || !effectiveActiveDmThreadId || document.hidden) {
      return;
    }
    markActiveDmRead(effectiveActiveDmThreadId, true, activeDmThreadUnreadCount > 0);
  }, [
    activeView,
    effectiveActiveDmThreadId,
    activeDmThreadUnreadCount,
    liveUser?.username,
    markActiveDmRead,
  ]);

  // Persist demo sandbox to localStorage only when explicitly in Demo sandbox mode
  useEffect(() => {
    if (!isDemoMode) return;
    try {
      const payload: PersistedState = {
        preferences,
        pins,
        boards,
        makers,
        channels,
        channelMessages,
        dmThreads,
        watchChat,
        notifications,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    isDemoMode,
    preferences,
    pins,
    boards,
    makers,
    channels,
    channelMessages,
    dmThreads,
    watchChat,
    notifications,
  ]);

  // Always persist UI & prompt preferences across refreshes (both live & demo)
  useEffect(() => {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Ignore storage quota errors
    }
  }, [preferences]);

  // Apply active theme, custom accent color, and load legacy fonts only on demand
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-studio-theme', preferences.theme);
    if (preferences.theme === 'legacy') {
      root.style.setProperty('--studio-accent', '#8C6E58');
      if (!document.getElementById('studio-legacy-fonts')) {
        const link = document.createElement('link');
        link.id = 'studio-legacy-fonts';
        link.rel = 'stylesheet';
        link.href =
          'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:ital,wght@0,400;0,500;0,600;1,400&family=Inter:ital,opsz,wght@0,14..32,400..700;1,14..32,400..700&display=swap';
        document.head.appendChild(link);
      }
    } else {
      root.style.setProperty('--studio-accent', preferences.accentColor);
    }
  }, [preferences.theme, preferences.accentColor]);

  const showToast = useCallback((msg: string) => {
    setToastText(msg);
    setToastBanner(null);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastText((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const showTopNotification = useCallback(
    (payload: {
      header: string;
      body?: string;
      kind: 'badge' | 'notify';
      isSystem?: boolean;
      actorHandle?: string;
    }) => {
      const id = Date.now() + Math.random();
      setToastText(null);
      setToastBanner({ id, ...payload });
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToastBanner((curr) => (curr?.id === id ? null : curr));
      }, 5000);
    },
    []
  );

  const ingestAdminNotifyList = useCallback(
    (items: AdminNotifyPayload[], allowPopup: boolean) => {
      if (items.length === 0) return;
      const myHandle = normalizeHandleKey(
        liveUserRef.current?.username ?? (isDemoMode ? CURRENT_USER_ID : GUEST_MAKER.handle)
      );
      setSentAdminNotifs((prev) => {
        const byId = new Map<string, AdminNotifyPayload>();
        [...items, ...prev].forEach((x) => byId.set(x.id, x));
        const merged = Array.from(byId.values()).sort(
          (a, b) => b.createdAtMs - a.createdAtMs
        );
        saveAdminNotifyLog(merged);
        return merged;
      });

      const targeted = items.filter((it) => isNotifyTargetedToHandle(it, myHandle));
      if (targeted.length === 0) return;

      const freshUnseen: AdminNotifyPayload[] = [];
      for (const it of targeted) {
        if (!seenAdminNotifyIdsRef.current.has(it.id)) {
          seenAdminNotifyIdsRef.current.add(it.id);
          freshUnseen.push(it);
        }
      }
      if (freshUnseen.length > 0) {
        saveSeenAdminNotifyIds(seenAdminNotifyIdsRef.current);
      }

      setNotifications((prev) => {
        const existingIds = new Set(prev.map((n) => n.id));
        const additions = targeted
          .map((it) => mapAdminNotifyToNotificationItem(it, false))
          .filter((n) => !existingIds.has(n.id));
        if (additions.length === 0) return prev;
        return [...additions, ...prev];
      });

      if (allowPopup && freshUnseen.length > 0) {
        const newest = [...freshUnseen].sort((a, b) => b.createdAtMs - a.createdAtMs)[0];
        playNotificationSound();
        showTopNotification({
          kind: newest.kind === 'badge' ? 'badge' : 'notify',
          isSystem: newest.kind === 'badge' || Boolean(newest.asSystem),
          actorHandle: newest.actorHandle,
          header:
            newest.kind === 'badge' && newest.badgeLabel
              ? `You've been awarded "${newest.badgeLabel}"!`
              : newest.header,
          body: newest.body,
        });
      }
    },
    [isDemoMode, showTopNotification]
  );

  const syncBackendReports = useCallback(async () => {
    if (!liveUserRef.current) return;
    setReportsLoading(true);
    try {
      const backendRows = await fetchBackendChatReports();
      if (backendRows && backendRows.length > 0) {
        const mapped: UserReport[] = backendRows.map((r: BackendChatReport) => {
          const ts =
            typeof r.reportedAt === 'number'
              ? r.reportedAt
              : r.reportedAt
              ? Date.parse(String(r.reportedAt)) || Date.now()
              : Date.now();
          const rawStatus = String(r.status || 'open').toLowerCase();
          const status: ReportStatus =
            rawStatus === 'resolved'
              ? 'resolved'
              : rawStatus === 'ignored' || rawStatus === 'dismissed'
              ? 'dismissed'
              : 'open';
          return {
            id: `bchat-${r.id}`,
            targetType: 'chat',
            targetId: r.messageId || String(r.id),
            targetLabel: r.messageAuthor
              ? `Chat message by @${r.messageAuthor}`
              : 'Chat message',
            targetHandle: r.messageAuthor ? normalizeHandleKey(r.messageAuthor) : undefined,
            room: r.room || undefined,
            messageBody: r.messageBody || undefined,
            reason: r.reason || 'Reported message',
            reporterHandle: normalizeHandleKey(r.reporter) || 'user',
            source: 'backend',
            status,
            createdAtMs: ts,
          };
        });
        setReports((prev) => {
          const byId = new Map<string, UserReport>();
          prev.forEach((p) => byId.set(p.id, p));
          mapped.forEach((m) => {
            const existing = byId.get(m.id);
            byId.set(m.id, existing ? { ...existing, ...m } : m);
          });
          const merged = Array.from(byId.values()).sort(
            (a, b) => b.createdAtMs - a.createdAtMs
          );
          reportsRef.current = merged;
          saveUserReports(merged);
          return merged;
        });
      }
    } finally {
      setReportsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!liveUser || isDemoMode) return;
    let cancelled = false;
    void fetchBackendMaintenance().then((enabled) => {
      if (cancelled || enabled === null) return;
      if (enabled !== adminStateRef.current.maintenance.enabled) {
        const next: GlobalAdminState = {
          ...adminStateRef.current,
          maintenance: {
            enabled,
            updatedAtMs: Date.now(),
          },
          updatedAtMs: Math.max(adminStateRef.current.updatedAtMs, Date.now()),
        };
        adminStateRef.current = next;
        saveGlobalAdminState(next);
        setAdminState(next);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [liveUser?.username, isDemoMode]);

  useEffect(() => {
    if (activeView === 'admin' && liveUser && !isDemoMode) {
      void syncBackendReports();
    }
  }, [activeView, liveUser?.username, isDemoMode, syncBackendReports]);

  const showTopNotificationRef = useRef(showTopNotification);
  showTopNotificationRef.current = showTopNotification;
  const ingestAdminNotifyListRef = useRef(ingestAdminNotifyList);
  ingestAdminNotifyListRef.current = ingestAdminNotifyList;

  // Global keyboard shortcuts (Monkeytype-inspired snappiness)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((o) => !o);
        return;
      }

      if (e.key === 'Escape') {
        setCommandOpen(false);
        setActivePinId(null);
        setComposerOpen(false);
        setComposerPromptContext(null);
        setPromptThreadOpen(false);
        setCustomizerOpen(false);
        setMobileMenuOpen(false);
        setMobileOnlineOpen(false);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';

      if (!isTyping && e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (!isTyping && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        if (!liveUserRef.current && !isDemoMode) {
          showToast('Sign in to log progress');
          setAuthModalOpen(true);
        } else {
          setComposerOpen(true);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDemoMode, showToast]);

  const requireAuth = useCallback(
    (actionLabel: string) => {
      if (liveUserRef.current || isDemoMode) return true;
      showToast(`Sign in to ${actionLabel}`);
      setAuthModalOpen(true);
      return false;
    },
    [isDemoMode, showToast]
  );

  const hydrateLiveWorkspace = useCallback(async (user: BackendUser) => {
    const data = await fetchLiveWorkspace(user.username);

    if (data.dailyPrompt && globalPromptConfigRef.current?.dailyPrompt === undefined) {
      setLiveDailyPrompt(data.dailyPrompt);
    }

    const lastActiveMap = data.lastActiveMap ?? {};
    const findMappedLastActive = (username: string) => {
      const lower = username.toLowerCase();
      return (
        lastActiveMap[username] ??
        Object.entries(lastActiveMap).find(([k]) => k.toLowerCase() === lower)?.[1]
      );
    };
    const mappedMakers = (data.users ?? [user]).map((u) => {
      const maker = mapBackendUserToMaker(u, user, data.statuses);
      const mergedLastActive = pickNewestTimestamp(
        maker.lastActive,
        findMappedLastActive(u.username)
      );
      return mergedLastActive ? { ...maker, lastActive: mergedLastActive } : maker;
    });
    if (!mappedMakers.some((m) => m.id.toLowerCase() === user.username.toLowerCase())) {
      mappedMakers.unshift(mapBackendUserToMaker(user, user, data.statuses));
    }
    setMakers(mappedMakers);
    markUserRealtimeOnline(user.username);

    if (data.posts) {
      setLiveLoadError(false);
      setPins((prev) => {
        const prevMap = Object.fromEntries(prev.map((p) => [p.id, p]));
        return data.posts!.map((post) =>
          mapBackendPostToPin(post, user.username, prevMap[post.id])
        );
      });
    } else if (pinsRef.current.length === 0) {
      setLiveLoadError(true);
    }

    const bookmarkIds = data.bookmarks.map((b) => b.id);
    setBoards([
      {
        id: 'bookmarks',
        name: 'Saved Bookmarks',
        description: 'Synced with your progressing.online bookmarks.',
        pinIds: bookmarkIds,
        updatedAt: 'live',
      },
    ]);

    const roomList = (data.rooms ?? []).map(mapBackendRoomToChannel);
    if (!roomList.some((r) => r.id === 'global')) {
      roomList.unshift({
        id: 'global',
        slug: 'global',
        topic: 'Community lounge on progressing.online',
        unreadCount: 0,
      });
    }
    setChannels(roomList);

    const requestedChannel = pendingDeepLinkRef.current.channelId;
    const matchedRequestedRoom = requestedChannel
      ? roomList.find(
          (r) =>
            r.id.toLowerCase() === requestedChannel.toLowerCase() ||
            r.slug.toLowerCase() === requestedChannel.toLowerCase()
        )
      : undefined;
    const defaultRoomId = matchedRequestedRoom?.id ?? roomList[0]?.id ?? 'global';
    pendingDeepLinkRef.current.channelId = undefined;
    setActiveLiveChannelId(defaultRoomId);

    const initialStreaks = loadDmStreaks(user.username);
    dmStreaksRef.current = initialStreaks;
    setDmStreaks(initialStreaks);

    const mappedThreads = data.conversations.map((conv) =>
      mapBackendConversationToDmThread(conv, [], user.username)
    );
    if (mappedThreads.length > 0) {
      setActiveDmThreadId(mappedThreads[0].id);
    } else {
      setActiveDmThreadId('');
    }
    data.conversations.forEach((conv) => {
      const lmId = conv.lastMessage?.id;
      if (lmId) {
        seenConvMsgIdsRef.current[conv.room.toLowerCase()] = lmId;
        playedDmSoundMsgIdsRef.current.add(lmId);
      }
    });
    dmAlertsSeededRef.current = true;
    setDmThreads(mappedThreads);

    setNotifications(
      data.notifications
        .filter((n) => !isDirectMessageBackendNotification(n))
        .map(mapBackendNotification)
    );

    // Paint workspace immediately before secondary chat/DM history background hydration
    setLiveLoading(false);

    // Defer channel & top DM message hydration cleanly in the background
    void (async () => {
      try {
        const topConvs = data.conversations.slice(0, 3);
        const [initialMessages, ...fetchedDmRooms] = await Promise.all([
          fetchRoomMessages(defaultRoomId, 50),
          ...topConvs.map((conv) => fetchRoomMessages(conv.room, 50)),
        ]);

        if (liveUserRef.current?.username !== user.username) return;

        setChannelMessages(
          initialMessages.map((m) => mapBackendMessageToChannelMessage(m, user.username))
        );

        if (topConvs.length > 0) {
          let nextLiveStreaks = dmStreaksRef.current;
          setDmThreads((prev) => {
            const byRoom = new Map(prev.map((t) => [t.id.toLowerCase(), t]));
            topConvs.forEach((conv, idx) => {
              const msgs = fetchedDmRooms[idx] ?? [];
              const hydrated = mapBackendConversationToDmThread(conv, msgs, user.username);
              hydrated.messages.forEach((m) => {
                if (m.id) playedDmSoundMsgIdsRef.current.add(m.id);
              });
              const existing = byRoom.get(conv.room.toLowerCase());
              byRoom.set(
                conv.room.toLowerCase(),
                existing ? mergeDmThreadReadState(existing, hydrated) : hydrated
              );
              const peerKey = (conv.with || hydrated.participantId || '').trim().toLowerCase();
              if (peerKey && hydrated.messages.length > 0) {
                const reconciled = reconcileDmStreakFromMessages(
                  nextLiveStreaks,
                  peerKey,
                  hydrated.messages,
                  [user.username, 'me'],
                  true,
                  undefined,
                  user.username
                );
                nextLiveStreaks = reconciled.nextMap;
              }
            });
            return sortDmThreadsByRecency(Array.from(byRoom.values()));
          });
          dmStreaksRef.current = nextLiveStreaks;
          setDmStreaks(nextLiveStreaks);
        }

        const pendingDm = pendingDeepLinkRef.current.dmHandle;
        if (pendingDm) {
          pendingDeepLinkRef.current.dmHandle = undefined;
          openDmRef.current(pendingDm);
        }
      } catch {
        // Non-fatal; individual views also hydrate on demand
      }
    })();

    const pendingPinId = pendingDeepLinkRef.current.pinId;
    if (pendingPinId) {
      pendingDeepLinkRef.current.pinId = undefined;
      void Promise.all([fetchPostDetail(pendingPinId), fetchPostComments(pendingPinId)]).then(
        ([detail, comments]) => {
          if (!detail && comments.length === 0) return;
          setPins((prev) => {
            const mappedComments = comments.map((c) =>
              mapBackendCommentToPinComment(c, makersByIdRef.current)
            );
            const exists = prev.some((p) => p.id === pendingPinId);
            if (!exists) {
              if (!detail) return prev;
              const fresh = mapBackendPostToPin(detail, user.username);
              return [{ ...fresh, comments: mappedComments }, ...prev];
            }
            return prev.map((pin) => {
              if (pin.id !== pendingPinId) return pin;
              const refreshed = detail ? mapBackendPostToPin(detail, user.username, pin) : pin;
              return {
                ...refreshed,
                comments: detail || mappedComments.length > 0 ? mappedComments : pin.comments,
              };
            });
          });
        }
      );
    }
  }, [markUserRealtimeOnline]);

  const hydratePublicWorkspace = useCallback(async () => {
    if (pinsRef.current.length === 0) {
      setLiveLoading(true);
    }
    try {
      const data = await fetchPublicWorkspace();

      if (globalPromptConfigRef.current?.dailyPrompt === undefined) {
        setLiveDailyPrompt(data.dailyPrompt ?? null);
      }

      const lastActiveMap = data.lastActiveMap ?? {};
      const findMappedLastActive = (username: string) => {
        const lower = username.toLowerCase();
        return (
          lastActiveMap[username] ??
          Object.entries(lastActiveMap).find(([k]) => k.toLowerCase() === lower)?.[1]
        );
      };
      let nextMakers: MakerProfile[] | null = null;
      if (data.users) {
        nextMakers = data.users.map((u) => {
          const maker = mapBackendUserToMaker(u, null, data.statuses);
          const mergedLastActive = pickNewestTimestamp(
            maker.lastActive,
            findMappedLastActive(u.username)
          );
          return mergedLastActive ? { ...maker, lastActive: mergedLastActive } : maker;
        });
        setMakers(nextMakers);
      }

      let nextPins: ProgressPin[] | null = null;
      if (data.posts) {
        setLiveLoadError(false);
        nextPins = data.posts.map((post) => mapBackendPostToPin(post, null));
        setPins(nextPins);
      } else if (pinsRef.current.length === 0) {
        setLiveLoadError(true);
      }

      if (nextPins && nextMakers) {
        savePublicWorkspaceCache({
          pins: nextPins,
          makers: nextMakers,
          dailyPrompt: data.dailyPrompt ?? null,
        });
      }

      setBoards([]);
      setChannels([]);
      setChannelMessages([]);
      setDmThreads([]);
      setActiveDmThreadId('');
      setWatchChat([]);
      setNotifications([]);

      const pendingPinId = pendingDeepLinkRef.current.pinId;
      if (pendingPinId) {
        pendingDeepLinkRef.current.pinId = undefined;
        void Promise.all([fetchPostDetail(pendingPinId), fetchPostComments(pendingPinId)]).then(
          ([detail, comments]) => {
            if (!detail && comments.length === 0) return;
            setPins((prev) => {
              const mappedComments = comments.map((c) =>
                mapBackendCommentToPinComment(c, makersByIdRef.current)
              );
              const exists = prev.some((p) => p.id === pendingPinId);
              if (!exists) {
                if (!detail) return prev;
                const fresh = mapBackendPostToPin(detail, null);
                return [{ ...fresh, comments: mappedComments }, ...prev];
              }
              return prev.map((pin) => {
                if (pin.id !== pendingPinId) return pin;
                const refreshed = detail ? mapBackendPostToPin(detail, null, pin) : pin;
                return {
                  ...refreshed,
                  comments: detail || mappedComments.length > 0 ? mappedComments : pin.comments,
                };
              });
            });
          }
        );
      }
    } finally {
      setLiveLoading(false);
    }
  }, []);

  // Poll live online users & daily prompt gently when browsing as a guest (no WebSocket)
  useEffect(() => {
    if (liveUser || isDemoMode) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      void fetchPublicWorkspace().then((data) => {
        if (liveUserRef.current) return;
        applyOnlinePresenceSnapshot(data.statuses ?? {}, data.lastActiveMap ?? {});
        if (data.dailyPrompt && globalPromptConfigRef.current?.dailyPrompt === undefined) {
          setLiveDailyPrompt(data.dailyPrompt);
        }
      });
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [liveUser, isDemoMode, applyOnlinePresenceSnapshot]);

  // Auto-restore live session if JWT token exists in storage + handle deep links & OAuth redirects
  useEffect(() => {
    const route = parseLocationRoute(window.location.pathname, window.location.search);

    if (route.watchCode) {
      setPendingWatchInviteCode(route.watchCode);
      setActiveWatchRoomCode(route.watchCode);
    }
    if (route.profileTab) {
      setProfileInitialTab(route.profileTab);
    }
    if (route.profileSettingsTab) {
      setProfileInitialSettingsTab(route.profileSettingsTab);
    }
    if (route.spotifyStatus) {
      showToast(
        route.spotifyStatus === 'connected'
          ? 'Spotify connected!'
          : "Couldn't connect Spotify. Check Redirect URI & User Management."
      );
    }
    if (route.profileHandle) {
      setPublicProfileHandle(route.profileHandle);
    }
    if (route.channelId) {
      setActiveLiveChannelId(route.channelId);
      pendingDeepLinkRef.current.channelId = route.channelId;
    }
    if (route.pinId) {
      setActivePinId(route.pinId);
      pendingDeepLinkRef.current.pinId = route.pinId;
    }
    if (route.dmHandle) {
      pendingDeepLinkRef.current.dmHandle = route.dmHandle;
    }

    setActiveView(route.view);

    if (route.shouldReplaceCleanUrl) {
      const cleanUrl = buildRouteUrl({
        view: route.view,
        pinId: route.pinId ?? null,
        profileHandle: route.profileHandle ?? null,
        channelId: route.channelId ?? null,
        dmHandle: route.dmHandle ?? null,
        watchCode: route.watchCode ?? null,
      });
      window.history.replaceState(null, '', cleanUrl);
    }
    routeBootstrappedRef.current = true;

    const token = getAuthToken();
    let cancelled = false;
    if (!token) {
      const cached = loadPublicWorkspaceCache();
      if (cached) {
        setMakers(cached.makers);
        setPins(cached.pins);
        if (cached.dailyPrompt && globalPromptConfigRef.current?.dailyPrompt === undefined) {
          setLiveDailyPrompt(cached.dailyPrompt);
        }
        setLiveLoading(false);
      }
      void hydratePublicWorkspace();
      return () => {
        cancelled = true;
      };
    }
    fetchMe().then((meUser) => {
      if (cancelled) return;
      if (meUser) {
        setLiveUser(meUser);
        void hydrateLiveWorkspace(meUser);
      } else {
        const cached = loadPublicWorkspaceCache();
        if (cached) {
          setMakers(cached.makers);
          setPins(cached.pins);
          if (cached.dailyPrompt && globalPromptConfigRef.current?.dailyPrompt === undefined) {
            setLiveDailyPrompt(cached.dailyPrompt);
          }
          setLiveLoading(false);
        }
        void hydratePublicWorkspace();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [hydrateLiveWorkspace, hydratePublicWorkspace, showToast]);

  // Persistent WebSocket for presence, notifications, channels, and DMs when signed in
  useEffect(() => {
    const token = getAuthToken();
    if (!liveUser || !token) {
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // Ignore close error
        }
        wsRef.current = null;
      }
      return;
    }

    const room =
      activeView === 'channels'
        ? activeLiveChannelId || 'global'
        : activeView === 'dms' && effectiveActiveDmThreadId
        ? effectiveActiveDmThreadId
        : activeView === 'watch' || watchPopoutEligible
        ? buildWatchRoomId(activeWatchRoomCode)
        : 'presence';

    let closed = false;
    let ws: WebSocket;
    try {
      ws = createChatWebSocket(room, token);
    } catch {
      return;
    }
    wsRef.current = ws;

    const sendReadReceipt = () => {
      const targetDmRoom = activeDmThreadIdRef.current || room;
      if (
        !document.hidden &&
        activeViewRef.current === 'dms' &&
        targetDmRoom.toLowerCase().startsWith('dm:')
      ) {
        markActiveDmReadRef.current(targetDmRoom, false);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'read',
              room: targetDmRoom,
              username: liveUserRef.current?.username,
            })
          );
        }
      }
    };

    const sendActivity = () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'activity', active: !document.hidden }));
      }
      if (!document.hidden && liveUserRef.current?.username) {
        markUserRealtimeOnline(liveUserRef.current.username);
      }
      sendReadReceipt();
    };
    ws.addEventListener('open', sendActivity);
    document.addEventListener('visibilitychange', sendActivity);
    window.addEventListener('focus', sendActivity);
    const heartbeatId = window.setInterval(() => {
      if (!document.hidden && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'activity', active: true }));
        if (liveUserRef.current?.username) {
          markUserRealtimeOnline(liveUserRef.current.username);
        }
      }
    }, 20_000);

    const READ_EVENT_TYPES = new Set([
      'read',
      'read-receipt',
      'seen',
      'room-read',
      'mark-read',
      'message-read',
      'messages-read',
    ]);

    ws.addEventListener('message', (event) => {
      if (closed) return;
      let payload: Record<string, unknown>;
      try {
        payload = JSON.parse(String(event.data));
      } catch {
        return;
      }

      const type = String(payload.type || '').toLowerCase();
      if (type === 'global-presence' && payload.statuses) {
        const statuses = payload.statuses as Record<string, unknown>;
        const wsLastActiveMap: Record<string, string | number> = {
          ...((payload.last_seen as Record<string, string | number> | undefined) ?? {}),
          ...((payload.lastSeen as Record<string, string | number> | undefined) ?? {}),
          ...((payload.last_active as Record<string, string | number> | undefined) ?? {}),
          ...((payload.lastActive as Record<string, string | number> | undefined) ?? {}),
        };
        applyOnlinePresenceSnapshot(statuses, wsLastActiveMap);
      } else if (READ_EVENT_TYPES.has(type)) {
        const readRoom = String(payload.room || room);
        const reader = String(
          payload.username ||
            payload.user ||
            payload.reader ||
            payload.author ||
            payload.by ||
            payload.from ||
            ''
        ).trim();
        if (reader) {
          markUserRealtimeOnline(reader, undefined, 15_000);
        }
        const myUsername = liveUserRef.current?.username;
        const rawReadAt =
          typeof payload.seenAt === 'string'
            ? payload.seenAt
            : typeof payload.readAt === 'string'
            ? payload.readAt
            : typeof payload.lastReadAt === 'string'
            ? payload.lastReadAt
            : new Date().toISOString();
        setDmThreads((prev) =>
          applyDmReadReceiptEvent(prev, {
            room: readRoom,
            reader,
            currentUsername: myUsername,
            readAtIso: rawReadAt,
          })
        );
      } else if (type === 'notification' && payload.notification) {
        const rawNotif = payload.notification as BackendNotification;
        if (rawNotif.actor) {
          markUserRealtimeOnline(rawNotif.actor, rawNotif.time, 15_000);
        }
        if (isDirectMessageBackendNotification(rawNotif)) {
          const senderHandle = String(rawNotif.actor || '').trim();
          const myUsername = liveUserRef.current?.username ?? '';
          const inferredRoom =
            String(rawNotif.room || rawNotif.channel || '').trim() ||
            (senderHandle && myUsername ? makeDmRoomId(myUsername, senderHandle) : '');
          const isViewingSenderDm = Boolean(
            !document.hidden &&
              activeViewRef.current === 'dms' &&
              inferredRoom &&
              activeDmThreadIdRef.current &&
              activeDmThreadIdRef.current.toLowerCase() === inferredRoom.toLowerCase()
          );
          if (!isViewingSenderDm) {
            triggerIncomingDmAlert(rawNotif.messageId || rawNotif.id);
          }
          return;
        }
        const mapped = mapBackendNotification(rawNotif);
        setNotifications((prev) => {
          if (prev.some((n) => n.id === mapped.id)) return prev;
          playNotificationSound();
          if (mapped.type === 'badge') {
            showTopNotificationRef.current({
              kind: 'badge',
              isSystem: true,
              header: mapped.message,
            });
          } else if (mapped.type === 'admin') {
            showTopNotificationRef.current({
              kind: 'notify',
              isSystem: Boolean(mapped.isSystem),
              actorHandle: mapped.actorId,
              header: mapped.title || mapped.message,
              body: mapped.body,
            });
          }
          return [mapped, ...prev];
        });
      } else if (type === 'typing' || type === 'stop-typing' || type === 'typing-stop') {
        const typingUser = String(
          payload.username || payload.author || payload.user || ''
        ).trim();
        const typingRoom = String(payload.room || room);
        const myUsername = liveUserRef.current?.username;
        if (
          !typingUser ||
          (myUsername && typingUser.toLowerCase() === myUsername.toLowerCase())
        ) {
          return;
        }
        const isStopped =
          type === 'stop-typing' ||
          type === 'typing-stop' ||
          payload.isTyping === false ||
          payload.typing === false;
        const timerKey = `${typingRoom}::${typingUser.toLowerCase()}`;
        if (typingTimersRef.current[timerKey]) {
          window.clearTimeout(typingTimersRef.current[timerKey]);
          delete typingTimersRef.current[timerKey];
        }
        if (isStopped) {
          setTypingByRoom((prev) => ({
            ...prev,
            [typingRoom]: (prev[typingRoom] || []).filter(
              (u) => u.toLowerCase() !== typingUser.toLowerCase()
            ),
          }));
          return;
        }
        setTypingByRoom((prev) => {
          const existing = prev[typingRoom] || [];
          if (existing.some((u) => u.toLowerCase() === typingUser.toLowerCase())) {
            return prev;
          }
          return { ...prev, [typingRoom]: [...existing, typingUser] };
        });
        typingTimersRef.current[timerKey] = window.setTimeout(() => {
          delete typingTimersRef.current[timerKey];
          setTypingByRoom((prev) => ({
            ...prev,
            [typingRoom]: (prev[typingRoom] || []).filter(
              (u) => u.toLowerCase() !== typingUser.toLowerCase()
            ),
          }));
        }, 4200);
      } else if (type === 'message' && payload.message) {
        const msg = payload.message as BackendChatMessage;
        const username = liveUserRef.current?.username ?? null;
        const myLower = username?.toLowerCase() ?? '';
        const msgRoom = msg.room || room;
        const timerKey = `${msgRoom}::${(msg.author || '').toLowerCase()}`;
        if (typingTimersRef.current[timerKey]) {
          window.clearTimeout(typingTimersRef.current[timerKey]);
          delete typingTimersRef.current[timerKey];
        }
        setTypingByRoom((prev) =>
          prev[msgRoom]?.some((u) => u.toLowerCase() === (msg.author || '').toLowerCase())
            ? {
                ...prev,
                [msgRoom]: prev[msgRoom].filter(
                  (u) => u.toLowerCase() !== (msg.author || '').toLowerCase()
                ),
              }
            : prev
        );
        if (msg.room && msg.room.startsWith('dm:')) {
          const isIncoming = myLower ? (msg.author || '').toLowerCase() !== myLower : true;
          const isActivelyOpen = Boolean(
            !document.hidden &&
              activeViewRef.current === 'dms' &&
              activeDmThreadIdRef.current &&
              activeDmThreadIdRef.current.toLowerCase() === msg.room.toLowerCase()
          );
          if (isIncoming && isActivelyOpen) {
            markActiveDmReadRef.current(msg.room, true, true);
          }
          if (isIncoming) {
            triggerIncomingDmAlert(msg.id);
          }
          if (msg.author) {
            markUserRealtimeOnline(msg.author, msg.time, 20_000);
          }
          setDmThreads((prev) =>
            reconcileIncomingDmMessage(prev, msg, {
              currentUsername: username,
              isActivelyOpen,
            })
          );
          if (isIncoming) {
            recordDmStreakRef.current(msg.room, 'peer', msg.author);
          }
        } else if (
          msg.room &&
          (msg.room.startsWith('watch:') || msg.room === WATCH_LOBBY_ROOM)
        ) {
          watchIngestRef.current(msg);
        } else if (msg.room === STUDIO_STORIES_ROOM) {
          setStories((prev) => {
            const res = reconcileStoryMessages(prev, deletedStoryIdsRef.current, [msg]);
            deletedStoryIdsRef.current = res.deletedIds;
            saveLocalStories(res.stories, res.deletedIds);
            return res.stories;
          });
          const nextPromptCfg = reconcilePromptConfigMessages(globalPromptConfigRef.current, [msg]);
          if (
            nextPromptCfg &&
            nextPromptCfg.updatedAtMs > (globalPromptConfigRef.current?.updatedAtMs ?? 0)
          ) {
            globalPromptConfigRef.current = nextPromptCfg;
            saveGlobalPromptConfig(nextPromptCfg);
            if (nextPromptCfg.dailyPrompt !== undefined) {
              setLiveDailyPrompt(nextPromptCfg.dailyPrompt);
            }
            setPreferences((prev) => ({
              ...prev,
              ...(typeof nextPromptCfg.showEvent === 'boolean'
                ? { showEvent: nextPromptCfg.showEvent }
                : {}),
              ...(typeof nextPromptCfg.showQAPrompt === 'boolean'
                ? { showQAPrompt: nextPromptCfg.showQAPrompt }
                : {}),
              ...(typeof nextPromptCfg.showPrompt2 === 'boolean'
                ? { showPrompt2: nextPromptCfg.showPrompt2 }
                : {}),
              ...(typeof nextPromptCfg.showPromptBanner === 'boolean'
                ? { showPromptBanner: nextPromptCfg.showPromptBanner }
                : {}),
            }));
          }
          const nextAdminState = reconcileAdminStateMessages(adminStateRef.current, [msg]);
          if (nextAdminState !== adminStateRef.current) {
            adminStateRef.current = nextAdminState;
            saveGlobalAdminState(nextAdminState);
            setAdminState(nextAdminState);
          }
          const decodedNotify = decodeAdminNotifyMessage(msg.body);
          if (decodedNotify) {
            ingestAdminNotifyListRef.current([decodedNotify], true);
          }
          const nextReports = reconcileUserReportMessages(reportsRef.current, [msg]);
          if (
            nextReports.length !== reportsRef.current.length ||
            nextReports.some(
              (r, idx) =>
                r.status !== reportsRef.current[idx]?.status ||
                r.id !== reportsRef.current[idx]?.id
            )
          ) {
            reportsRef.current = nextReports;
            saveUserReports(nextReports);
            setReports(nextReports);
          }
        } else if (msg.room && isCallRoomId(msg.room)) {
          callIngestRef.current(msg);
        } else {
          const mappedMsg = mapBackendMessageToChannelMessage(msg, username);
          const isSelf = username
            ? (mappedMsg.authorId || '').toLowerCase() === username.toLowerCase()
            : false;
          setChannelMessages((prev) => {
            if (prev.some((m) => m.id === mappedMsg.id)) return prev;
            if (isSelf) {
              const optIdx = prev.findIndex(
                (m) =>
                  (m.deliveryStatus === 'sending' || m.deliveryStatus === 'failed') &&
                  m.channelId === mappedMsg.channelId &&
                  m.text.trim() === mappedMsg.text.trim() &&
                  Boolean(m.stickerUrl) === Boolean(mappedMsg.stickerUrl) &&
                  Boolean(m.imageUrl) === Boolean(mappedMsg.imageUrl)
              );
              if (optIdx >= 0) {
                const optId = prev[optIdx].id;
                if (pendingSendTimersRef.current[optId]) {
                  window.clearTimeout(pendingSendTimersRef.current[optId]);
                  delete pendingSendTimersRef.current[optId];
                }
                delete failedChannelPayloadsRef.current[optId];
                return prev.map((m, idx) =>
                  idx === optIdx ? { ...mappedMsg, deliveryStatus: 'sent' } : m
                );
              }
            } else {
              playReceiveSound();
            }
            return [...prev, { ...mappedMsg, deliveryStatus: 'sent' }];
          });
        }
      } else if (type === 'reaction' && payload.messageId && payload.reactions) {
        const msgId = String(payload.messageId);
        const reactionsObj = payload.reactions as Record<string, string[]>;
        const username = liveUserRef.current?.username ?? null;
        const usernameLower = username?.toLowerCase() ?? '';
        const mappedReactions = Object.entries(reactionsObj).map(([emoji, users]) => ({
          emoji,
          count: users.length,
          reacted: usernameLower
            ? users.some((u) => String(u).toLowerCase() === usernameLower)
            : false,
        }));
        playReactionSound();
        setChannelMessages((prev) =>
          prev.map((m) =>
            m.id === msgId ? { ...m, reactions: mappedReactions } : m
          )
        );
        setDmThreads((prev) => {
          let touched = false;
          const next = prev.map((t) => {
            if (!t.messages.some((m) => m.id === msgId)) return t;
            touched = true;
            return {
              ...t,
              messages: t.messages.map((m) =>
                m.id === msgId ? { ...m, reactions: mappedReactions } : m
              ),
            };
          });
          return touched ? next : prev;
        });
      }
    });

    return () => {
      closed = true;
      window.clearInterval(heartbeatId);
      document.removeEventListener('visibilitychange', sendActivity);
      window.removeEventListener('focus', sendActivity);
      if (!document.hidden && liveUserRef.current?.username) {
        markUserRealtimeOnline(liveUserRef.current.username, undefined, 10_000);
      }
      setTypingByRoom((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      try {
        ws.close();
      } catch {
        // Ignore close error
      }
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
    };
  }, [
    liveUser,
    activeView,
    activeLiveChannelId,
    effectiveActiveDmThreadId,
    activeWatchRoomCode,
    watchPopoutEligible,
    applyOnlinePresenceSnapshot,
    markUserRealtimeOnline,
  ]);

  // Keep DM read receipts, unread counts, and peer replies synced across conversations
  // and on active threads even if WS read events are dropped or the user is in another view.
  useEffect(() => {
    if (!liveUser) return;
    const username = liveUser.username;
    const targetRoom = activeView === 'dms' ? effectiveActiveDmThreadId : '';
    let cancelled = false;

    const pollConversationsAndActiveRoom = async () => {
      if (cancelled) return;
      try {
        const [conversations, roomMsgs] = await Promise.all([
          fetchConversations(),
          targetRoom && !document.hidden
            ? fetchRoomMessages(targetRoom, 50)
            : Promise.resolve(null),
        ]);
        if (cancelled) return;

        const matchingConv = targetRoom
          ? conversations.find((c) => c.room.toLowerCase() === targetRoom.toLowerCase())
          : undefined;
        const participant =
          matchingConv?.with ||
          (targetRoom
            ? targetRoom
                .replace(/^dm:/i, '')
                .split(':')
                .find((p) => p.toLowerCase() !== username.toLowerCase())
            : undefined) ||
          '';

        let hydratedActive: DirectThread | null = null;
        if (targetRoom && roomMsgs) {
          hydratedActive = mapBackendConversationToDmThread(
            matchingConv ?? { room: targetRoom, with: participant },
            roomMsgs,
            username
          );
          if (participant && hydratedActive.messages.length > 0) {
            const reconciled = reconcileDmStreakFromMessages(
              dmStreaksRef.current,
              participant,
              hydratedActive.messages,
              [username, 'me'],
              true,
              undefined,
              username
            );
            if (reconciled.changed) {
              dmStreaksRef.current = reconciled.nextMap;
              setDmStreaks(reconciled.nextMap);
            }
          }
          const newest = hydratedActive.messages[hydratedActive.messages.length - 1];
          if (newest?.createdAtIso) {
            const msgMs = parsePresenceTimestampMs(newest.createdAtIso);
            const age = Date.now() - msgMs;
            if (!Number.isNaN(msgMs) && age >= -300_000 && age < 120_000 && newest.senderId) {
              markUserRealtimeOnline(newest.senderId, newest.createdAtIso, 20_000);
            }
          }
          if (
            !document.hidden &&
            activeViewRef.current === 'dms' &&
            newest &&
            newest.senderId.toLowerCase() !== username.toLowerCase() &&
            newest.senderId.toLowerCase() !== 'me'
          ) {
            markActiveDmReadRef.current(targetRoom, true, true);
          }
        }

        const nowPollMs = Date.now();
        for (const conv of conversations) {
          if (conv.with) {
            const withLower = conv.with.toLowerCase();
            if (
              !makersByIdRef.current[conv.with] &&
              !Object.values(makersByIdRef.current).some(
                (m) => m.handle.toLowerCase() === withLower
              )
            ) {
              hydrateMissingMaker(conv.with);
            }
          }
          const lm = conv.lastMessage;
          if (!lm?.author) continue;
          const roomKey = conv.room.toLowerCase();
          const prevSeenId = seenConvMsgIdsRef.current[roomKey];
          const isNewUnseenId = Boolean(lm.id && prevSeenId && lm.id !== prevSeenId);
          if (lm.id) seenConvMsgIdsRef.current[roomKey] = lm.id;
          const isFromPeer = lm.author.toLowerCase() !== username.toLowerCase();
          if (dmAlertsSeededRef.current && isNewUnseenId && isFromPeer) {
            triggerIncomingDmAlert(lm.id);
          } else if (!dmAlertsSeededRef.current && lm.id) {
            playedDmSoundMsgIdsRef.current.add(lm.id);
          }
          const lmMs = lm.time ? parsePresenceTimestampMs(lm.time) : Number.NaN;
          const age = nowPollMs - lmMs;
          if (isNewUnseenId || (!Number.isNaN(lmMs) && age >= -300_000 && age < 120_000)) {
            markUserRealtimeOnline(lm.author, lm.time, 20_000);
          }
        }
        dmAlertsSeededRef.current = true;

        setDmThreads((prev) => {
          const { nextThreads: afterConvs, changed: convChanged } =
            mergeConversationsReadSnapshot(prev, conversations, {
              currentUsername: username,
              activeDmRoomId: targetRoom || null,
              isViewingActiveDm: activeViewRef.current === 'dms' && !document.hidden,
              recentlyMarkedReadAtByRoom: recentlyMarkedReadAtRef.current,
            });
          if (!hydratedActive || !targetRoom) {
            return convChanged ? afterConvs : prev;
          }

          let activeChanged = false;
          const afterRoom = afterConvs.map((t) => {
            if (t.id.toLowerCase() !== targetRoom.toLowerCase()) return t;
            const merged = mergeDmThreadReadState(t, {
              ...hydratedActive!,
              participantId: t.participantId || hydratedActive!.participantId,
              unreadCount:
                activeViewRef.current === 'dms' && !document.hidden
                  ? 0
                  : t.unreadCount,
            });
            const diff =
              merged.lastReadAt !== t.lastReadAt ||
              merged.unreadCount !== t.unreadCount ||
              merged.messages.length !== t.messages.length ||
              merged.messages.some((m, i) => {
                const old = t.messages[i];
                return (
                  !old ||
                  old.id !== m.id ||
                  old.seenByPeer !== m.seenByPeer ||
                  old.seenAt !== m.seenAt ||
                  old.deliveryStatus !== m.deliveryStatus
                );
              });
            if (!diff) return t;
            activeChanged = true;
            return merged;
          });
          return activeChanged
            ? sortDmThreadsByRecency(afterRoom)
            : convChanged
            ? afterConvs
            : prev;
        });
      } catch {
        // Ignore transient polling failures
      }
    };

    const pollIntervalMs = activeView === 'dms' ? 2500 : 10000;
    const onWake = () => {
      if (!document.hidden) {
        void pollConversationsAndActiveRoom();
      }
    };
    const initTimer = window.setTimeout(() => {
      void pollConversationsAndActiveRoom();
    }, 350);
    const intervalId = window.setInterval(() => {
      void pollConversationsAndActiveRoom();
    }, pollIntervalMs);
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('focus', onWake);

    return () => {
      cancelled = true;
      window.clearTimeout(initTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('focus', onWake);
    };
  }, [
    liveUser,
    activeView,
    effectiveActiveDmThreadId,
    hydrateMissingMaker,
    markUserRealtimeOnline,
  ]);

  const spotifyConnectedKey = useMemo(
    () =>
      makers
        .filter((m) => m.spotifyAccount?.connected && m.backendId)
        .map((m) => `${m.id}:${m.backendId}`)
        .sort()
        .join('|'),
    [makers]
  );

  // Poll live Spotify activity for connected accounts so the online rail, avatars, and DMs stay fresh
  useEffect(() => {
    if (!liveUser || !spotifyConnectedKey) return;
    const targets = spotifyConnectedKey.split('|').map((entry) => {
      const idx = entry.indexOf(':');
      return { id: entry.slice(0, idx), backendId: entry.slice(idx + 1) };
    });
    let cancelled = false;

    const refreshSpotifyActivity = async () => {
      if (cancelled || document.hidden) return;
      const results = await Promise.all(
        targets.map(async (t) => {
          const sp = await fetchSpotifyNowPlaying(t.backendId).catch(() => null);
          const p = sp?.playing;
          if (p?.isPlaying && p.trackName) {
            return [
              t.id,
              {
                trackName: p.trackName,
                artistNames: p.artistNames || p.artistName,
                albumArt: p.albumArt,
                trackUrl: p.trackUrl,
                isPlaying: true,
              },
            ] as const;
          }
          return [t.id, null] as const;
        })
      );
      if (cancelled) return;
      setListeningByUser((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const [id, activity] of results) {
          const old = prev[id];
          if (!activity) {
            if (old) {
              delete next[id];
              changed = true;
            }
          } else if (
            !old ||
            old.trackName !== activity.trackName ||
            old.artistNames !== activity.artistNames ||
            old.isPlaying !== activity.isPlaying
          ) {
            next[id] = activity;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    };

    void refreshSpotifyActivity();
    const timer = window.setInterval(() => {
      void refreshSpotifyActivity();
    }, 20_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [liveUser, spotifyConnectedKey]);

  const robloxConnectedKey = useMemo(
    () =>
      makers
        .filter((m) => m.online && m.robloxAccount?.connected && m.backendId)
        .map((m) => `${m.id}:${m.backendId}`)
        .sort()
        .join('|'),
    [makers]
  );

  // Poll live Roblox activity for connected online accounts so the right rail stays accurate
  useEffect(() => {
    if (!liveUser || !robloxConnectedKey) {
      setRobloxByUser((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      return;
    }
    const targets = robloxConnectedKey.split('|').map((entry) => {
      const idx = entry.indexOf(':');
      return { id: entry.slice(0, idx), backendId: entry.slice(idx + 1) };
    });
    let cancelled = false;

    const refreshRobloxActivity = async () => {
      if (cancelled || document.hidden) return;
      const results = await Promise.all(
        targets.map(async (t) => {
          const rb = await fetchRobloxPresence(t.backendId).catch(() => null);
          const norm = normalizeRobloxPresence(rb);
          if (norm && (norm.state === 'in_game' || norm.state === 'in_studio')) {
            return [
              t.id,
              {
                state: norm.state,
                gameName: norm.gameName,
                gameUrl: norm.gameUrl,
                inlineLabel: norm.inlineLabel,
              },
            ] as const;
          }
          return [t.id, null] as const;
        })
      );
      if (cancelled) return;
      setRobloxByUser((prev) => {
        const next = { ...prev };
        let changed = false;
        const activeIds = new Set(targets.map((t) => t.id));
        for (const existingId of Object.keys(next)) {
          if (!activeIds.has(existingId)) {
            delete next[existingId];
            changed = true;
          }
        }
        for (const [id, activity] of results) {
          const old = prev[id];
          if (!activity) {
            if (old) {
              delete next[id];
              changed = true;
            }
          } else if (
            !old ||
            old.state !== activity.state ||
            old.gameName !== activity.gameName ||
            old.inlineLabel !== activity.inlineLabel
          ) {
            next[id] = activity;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    };

    void refreshRobloxActivity();
    const timer = window.setInterval(() => {
      void refreshRobloxActivity();
    }, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [liveUser, robloxConnectedKey]);

  const enrichedMakers = useMemo(() => {
    const allowMoods = preferences.showMoodStatuses !== false;
    const modMap = adminState.moderation;
    return makers.map((m) => {
      const listening = listeningByUser[m.id];
      const roblox = m.online ? robloxByUser[m.id] : undefined;
      const rawMood = moodStatuses[m.handle.toLowerCase()] ?? m.customMood ?? null;
      const customMood = allowMoods && m.online ? rawMood : null;
      const clearExistingMood = Boolean(m.customMood) && !customMood;
      const modEntry = modMap[normalizeHandleKey(m.handle)];
      const locked = Boolean(modEntry?.locked);
      const banned = Boolean(modEntry?.banned);
      const moderationReason = modEntry?.reason;
      const modChanged =
        Boolean(m.locked) !== locked ||
        Boolean(m.banned) !== banned ||
        m.moderationReason !== moderationReason;
      if (!listening && !roblox && !customMood && !clearExistingMood && !modChanged) {
        return m;
      }
      return {
        ...m,
        ...(listening ? { listeningActivity: listening } : {}),
        ...(roblox ? { robloxActivity: roblox } : {}),
        customMood,
        locked,
        banned,
        moderationReason,
      };
    });
  }, [
    makers,
    listeningByUser,
    robloxByUser,
    moodStatuses,
    preferences.showMoodStatuses,
    adminState.moderation,
  ]);

  const makersById = useMemo(
    () => Object.fromEntries(enrichedMakers.map((m) => [m.id, m])),
    [enrichedMakers]
  );
  const makersByIdRef = useRef<Record<string, MakerProfile>>(makersById);
  useEffect(() => {
    makersByIdRef.current = makersById;
  }, [makersById]);

  const pinsById = useMemo(
    () => Object.fromEntries(pins.map((p) => [p.id, p])),
    [pins]
  );

  const isGuestLive = !liveUser && !isDemoMode;
  const currentUserId = liveUser
    ? liveUser.username
    : isDemoMode
    ? CURRENT_USER_ID
    : GUEST_MAKER.id;
  const me = liveUser
    ? makersById[liveUser.username] ?? enrichedMakers[0] ?? GUEST_MAKER
    : isDemoMode
    ? makersById[CURRENT_USER_ID] ?? enrichedMakers[0] ?? GUEST_MAKER
    : GUEST_MAKER;
  const onlineMakers = useMemo(
    () => enrichedMakers.filter((m) => m.online),
    [enrichedMakers]
  );

  const watchParties = useWatchParties({
    seedSessions: SEED_WATCH_SESSIONS,
    seedChat: watchChat,
    currentUser: me,
    liveUser,
    isActiveView: activeView === 'watch' || watchPopoutEligible,
    onToast: showToast,
  });
  watchIngestRef.current = watchParties.ingestBackendWatchMessage;

  const voiceCall = useVoiceCall({
    currentUser: me,
    liveUser,
    onToast: showToast,
    onNavigateToCall: (call) => {
      if (call.kind === 'voice') {
        setSelectedVoiceChannelId(call.voiceChannelId || call.callId);
        setActiveView('channels');
      } else if (call.partnerHandle) {
        openDmRef.current(call.partnerHandle);
      } else {
        setActiveView('dms');
      }
    },
    onEmitCallLog: (log, partnerHandle) => {
      emitCallLogRef.current(log, partnerHandle);
    },
  });
  callIngestRef.current = voiceCall.ingestBackendCallMessage;

  const postCommentingPresence = usePostCommentingPresence({
    currentUser: me,
    liveUser,
    enabled: activeView === 'explore' || Boolean(activePinId),
  });

  useEffect(() => {
    if (activeView === 'watch') {
      setWatchPopoutEligible(true);
    }
  }, [activeView]);

  const activeWatchParty = useMemo(
    () =>
      watchParties.parties.find(
        (p) => !p.ended && normalizeRoomCode(p.code) === normalizeRoomCode(watchParties.activePartyCode)
      ) ?? null,
    [watchParties.parties, watchParties.activePartyCode]
  );

  const makersWithWatchActivity = useMemo(() => {
    const byHandle = resolveWatchActivityByHandle({
      parties: watchParties.parties,
      participantsByRoom: watchParties.participantsByRoom,
      activeWatchParty,
      currentUserHandle: me.handle,
      isCurrentUserWatchingActiveParty: activeView === 'watch' || watchPopoutEligible,
    });
    const callByHandle = resolveCallActivityByHandle({
      participantsByCallId: voiceCall.participantsByCallId,
      metaByCallId: voiceCall.metaByCallId,
    });

    if (byHandle.size === 0 && callByHandle.size === 0) return enrichedMakers;
    return enrichedMakers.map((m) => {
      const key = m.handle.toLowerCase();
      const watchActivity = byHandle.get(key);
      const callActivity = callByHandle.get(key);
      if (!watchActivity && !callActivity) return m;
      return {
        ...m,
        online: true,
        presenceState: m.presenceState === 'offline' ? 'online' : m.presenceState,
        ...(watchActivity ? { watchActivity } : {}),
        ...(callActivity ? { callActivity } : {}),
      };
    });
  }, [
    enrichedMakers,
    watchParties.parties,
    watchParties.participantsByRoom,
    voiceCall.participantsByCallId,
    voiceCall.metaByCallId,
    activeView,
    watchPopoutEligible,
    activeWatchParty,
    me.handle,
  ]);

  const makersWithActivityById = useMemo(
    () => Object.fromEntries(makersWithWatchActivity.map((m) => [m.id, m])),
    [makersWithWatchActivity]
  );

  const makersWithActivityByHandle = useMemo(
    () =>
      Object.fromEntries(
        makersWithWatchActivity.map((m) => [m.handle.trim().toLowerCase(), m])
      ),
    [makersWithWatchActivity]
  );

  const storiesByHandle = useMemo(() => groupStoriesByAuthor(stories), [stories]);

  const storyViewerAuthorsOrder = useMemo(() => {
    const order: string[] = [];
    const myKey = me.handle.trim().toLowerCase();
    if ((storiesByHandle.get(myKey)?.length ?? 0) > 0) {
      order.push(me.handle);
    }
    const orderedFriends = buildFriendsStripOrder(
      makersWithWatchActivity,
      me,
      storiesByHandle,
      viewedStoryIds
    );
    for (const f of orderedFriends) {
      if ((storiesByHandle.get(f.handle.trim().toLowerCase())?.length ?? 0) > 0) {
        order.push(f.handle);
      }
    }
    return order;
  }, [me, makersWithWatchActivity, storiesByHandle, viewedStoryIds]);

  useEffect(() => {
    setViewedStoryIds(loadViewedStoryIds(me.handle));
  }, [me.handle]);

  useEffect(() => {
    saveLocalStories(stories, deletedStoryIdsRef.current);
  }, [stories]);

  useEffect(() => {
    if (!liveUser) return;
    let cancelled = false;
    const syncStoriesFromRoom = async () => {
      if (cancelled) return;
      const msgs = await fetchRoomMessages(STUDIO_STORIES_ROOM, 100).catch(() => null);
      if (cancelled || !msgs) return;
      setStories((prev) => {
        const res = reconcileStoryMessages(prev, deletedStoryIdsRef.current, msgs);
        deletedStoryIdsRef.current = res.deletedIds;
        saveLocalStories(res.stories, res.deletedIds);
        return res.stories;
      });
      const nextPromptCfg = reconcilePromptConfigMessages(globalPromptConfigRef.current, msgs);
      if (
        nextPromptCfg &&
        nextPromptCfg.updatedAtMs >= (globalPromptConfigRef.current?.updatedAtMs ?? 0)
      ) {
        globalPromptConfigRef.current = nextPromptCfg;
        saveGlobalPromptConfig(nextPromptCfg);
        if (nextPromptCfg.dailyPrompt !== undefined) {
          setLiveDailyPrompt(nextPromptCfg.dailyPrompt);
        }
        setPreferences((prev) => ({
          ...prev,
          ...(typeof nextPromptCfg.showEvent === 'boolean'
            ? { showEvent: nextPromptCfg.showEvent }
            : {}),
          ...(typeof nextPromptCfg.showQAPrompt === 'boolean'
            ? { showQAPrompt: nextPromptCfg.showQAPrompt }
            : {}),
          ...(typeof nextPromptCfg.showPrompt2 === 'boolean'
            ? { showPrompt2: nextPromptCfg.showPrompt2 }
            : {}),
          ...(typeof nextPromptCfg.showPromptBanner === 'boolean'
            ? { showPromptBanner: nextPromptCfg.showPromptBanner }
            : {}),
        }));
      }
      const nextAdminState = reconcileAdminStateMessages(adminStateRef.current, msgs);
      adminStateRef.current = nextAdminState;
      saveGlobalAdminState(nextAdminState);
      setAdminState(nextAdminState);
      const notifyBatch = msgs
        .map((m) => decodeAdminNotifyMessage(m.body))
        .filter((x): x is AdminNotifyPayload => Boolean(x));
      if (notifyBatch.length > 0) {
        ingestAdminNotifyListRef.current(notifyBatch, true);
      }
      const nextReports = reconcileUserReportMessages(reportsRef.current, msgs);
      reportsRef.current = nextReports;
      saveUserReports(nextReports);
      setReports(nextReports);
    };
    void syncStoriesFromRoom();
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        void syncStoriesFromRoom();
      }
    }, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [liveUser?.username]);

  const activeDmThread = useMemo(
    () =>
      dmThreads.find(
        (t) => t.id.toLowerCase() === effectiveActiveDmThreadId.toLowerCase()
      ) ?? null,
    [dmThreads, effectiveActiveDmThreadId]
  );

  const activeDmPartnerHandle = useMemo(() => {
    if (!activeDmThread) return null;
    const partner = activeDmThread.participantId;
    if (!partner) return null;
    return makersWithActivityById[partner]?.handle ?? partner;
  }, [activeDmThread, makersWithActivityById]);

  const watchViewerCountsByRoom = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const [roomKey, list] of Object.entries(watchParties.participantsByRoom)) {
      counts[roomKey] = list.length;
      const normalized = normalizeRoomCode(roomKey);
      if (normalized) counts[normalized] = list.length;
    }
    return counts;
  }, [watchParties.participantsByRoom]);

  const activeVoiceRooms = useMemo<ActiveVoiceRoomSummary[]>(() => {
    return VOICE_CHANNELS.map((vc) => {
      const members = voiceCall.participantsByCallId[vc.id] ?? [];
      return {
        id: vc.id,
        name: vc.name,
        memberCount: members.length,
        memberHandles: members.map((m) => m.handle),
      };
    }).filter((vc) => vc.memberCount > 0);
  }, [voiceCall.participantsByCallId]);

  const dailyPromptAnswers = useMemo(
    () =>
      pins.filter(
        (pin) =>
          pin.tags.some((t) => normalizeTopicTag(t) === 'daily-prompt') ||
          /#daily-prompt\b/i.test(`${pin.title} ${pin.note}`)
      ),
    [pins]
  );

  // Clean shareable URLs + browser Back/Forward (popstate) support
  useEffect(() => {
    if (!routeBootstrappedRef.current) return;
    if (isHandlingPopStateRef.current) {
      isHandlingPopStateRef.current = false;
      return;
    }
    const targetUrl = buildRouteUrl({
      view: activeView,
      pinId: activePinId,
      profileHandle: publicProfileHandle,
      channelId: activeLiveChannelId,
      dmHandle: activeDmPartnerHandle,
      watchCode: activeWatchRoomCode,
    });
    if (window.location.pathname !== targetUrl) {
      window.history.pushState(null, '', targetUrl);
    }
  }, [
    activeView,
    activePinId,
    publicProfileHandle,
    activeLiveChannelId,
    activeDmPartnerHandle,
    activeWatchRoomCode,
  ]);

  useEffect(() => {
    const onPopState = () => {
      isHandlingPopStateRef.current = true;
      const parsed = parseLocationRoute(window.location.pathname, window.location.search);
      setActivePinId(parsed.pinId ?? null);
      if (parsed.profileHandle) {
        setPublicProfileHandle(parsed.profileHandle);
      }
      if (parsed.channelId) {
        setActiveLiveChannelId(parsed.channelId);
      }
      if (parsed.watchCode) {
        setPendingWatchInviteCode(parsed.watchCode);
        setActiveWatchRoomCode(parsed.watchCode);
      }
      if (parsed.dmHandle && liveUserRef.current) {
        openDmRef.current(parsed.dmHandle);
      }
      setActiveView(parsed.view);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const activeCallParticipants = useMemo(() => {
    if (!voiceCall.activeCall) return [];
    return voiceCall.participantsByCallId[voiceCall.activeCall.callId] ?? [];
  }, [voiceCall.activeCall, voiceCall.participantsByCallId]);

  const isViewingCallInline = Boolean(
    voiceCall.activeCall &&
      ((activeView === 'dms' &&
        voiceCall.activeCall.kind === 'dm' &&
        activeDmPartnerHandle &&
        voiceCall.activeCall.partnerHandle?.toLowerCase() ===
          activeDmPartnerHandle.toLowerCase()) ||
        (activeView === 'channels' &&
          voiceCall.activeCall.kind === 'voice' &&
          selectedVoiceChannelId === voiceCall.activeCall.callId))
  );

  const handleOpenActiveCall = useCallback(() => {
    const call = voiceCall.activeCall;
    if (!call) return;
    if (call.kind === 'voice') {
      setSelectedVoiceChannelId(call.voiceChannelId || call.callId);
      setActiveView('channels');
    } else if (call.partnerHandle) {
      openDmRef.current(call.partnerHandle);
    } else {
      setActiveView('dms');
    }
  }, [voiceCall.activeCall]);

  const showWatchPopout = Boolean(
    watchPopoutEligible &&
      activeView !== 'watch' &&
      activeWatchParty &&
      activeWatchParty.queue.length > 0
  );

  const handleCloseWatchPopout = useCallback(() => {
    setWatchPopoutEligible(false);
  }, []);

  // Poll live Spotify Listen Together session so the sleek mini-player pops up across pages
  useEffect(() => {
    if (!liveUser) {
      setActiveListenSession(null);
      return;
    }
    const myLower = liveUser.username.toLowerCase();
    let cancelled = false;

    const refreshSession = async () => {
      if (cancelled || document.hidden) return;
      const sessions = await fetchListenSessions().catch(() => []);
      if (cancelled) return;
      const mine =
        sessions.find(
          (s) =>
            s.hostUsername.toLowerCase() === myLower ||
            (s.participants ?? []).some((p) => p.toLowerCase() === myLower)
        ) ?? null;
      setActiveListenSession(mine);
    };

    void refreshSession();
    const timer = window.setInterval(() => {
      void refreshSession();
    }, 15_000);
    const onChanged = () => {
      void refreshSession();
    };
    window.addEventListener(LISTEN_SESSION_CHANGED_EVENT, onChanged);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener(LISTEN_SESSION_CHANGED_EVENT, onChanged);
    };
  }, [liveUser]);

  const showListenPopout = Boolean(
    liveUser &&
      activeListenSession &&
      !dismissedListenSessionIds.includes(activeListenSession.id)
  );

  const handleSyncListenPopout = useCallback(
    async (sessionId: string) => {
      if (!liveUser) return;
      setListenMiniSyncing(true);
      const sync = await syncMeToListenSession(sessionId, liveUser.id);
      setListenMiniSyncing(false);
      showToast(sync.synced ? 'Synced with Spotify!' : sync.reason || "Couldn't sync.");
    },
    [liveUser, showToast]
  );

  const handleDismissListenPopout = useCallback((sessionId: string) => {
    setDismissedListenSessionIds((prev) =>
      prev.includes(sessionId) ? prev : [...prev, sessionId]
    );
  }, []);

  useEffect(() => {
    if (watchParties.activePartyCode !== activeWatchRoomCode) {
      setActiveWatchRoomCode(watchParties.activePartyCode);
    }
  }, [watchParties.activePartyCode, activeWatchRoomCode]);

  useEffect(() => {
    if (!pendingWatchInviteCode) return;
    watchParties.selectOrJoinParty(pendingWatchInviteCode);
    setPendingWatchInviteCode(null);
  }, [pendingWatchInviteCode, watchParties]);
  const unreadNotifications = countUnreadNotifications(notifications);
  const unreadDms = countUnreadDirectMessages(dmThreads);
  const unreadChannels = channels.reduce((acc, c) => acc + c.unreadCount, 0);
  const totalTabUnread = unreadDms + unreadNotifications + unreadChannels;

  useEffect(() => {
    updateBrowserTabBadge({
      unreadCount: totalTabUnread,
      accentColor: preferences.accentColor,
    });
  }, [totalTabUnread, preferences.accentColor]);

  const handleSelectTheme = (themeId: ThemeId) => {
    const themeMeta = STUDIO_THEMES.find((t) => t.id === themeId);
    setPreferences((prev) => {
      const next = {
        ...prev,
        theme: themeId,
        accentColor:
          themeId === 'legacy'
            ? '#8C6E58'
            : themeMeta?.swatchAccent ?? prev.accentColor,
      };
      try {
        window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const handleCycleTheme = () => {
    // Only cycle standard themes; Legacy must be chosen manually
    const cycleableThemes = STUDIO_THEMES.filter((t) => t.id !== 'legacy');
    const idx = cycleableThemes.findIndex((t) => t.id === preferences.theme);
    const next =
      idx === -1
        ? cycleableThemes[0]
        : cycleableThemes[(idx + 1) % cycleableThemes.length];
    handleSelectTheme(next.id);
    showToast(`Theme: ${next.name}`);
  };

  const handleOpenPin = async (pinId: string) => {
    setActivePinId(pinId);
    const existingPin = pins.find((p) => p.id === pinId);
    if (existingPin && !existingPin.isLivePost) {
      return;
    }
    const [detail, comments] = await Promise.all([
      fetchPostDetail(pinId),
      fetchPostComments(pinId),
    ]);
    setPins((prev) => {
      const mappedComments = comments.map((c) =>
        mapBackendCommentToPinComment(c, makersById)
      );
      const exists = prev.some((p) => p.id === pinId);
      if (!exists) {
        if (!detail) return prev;
        const freshPin = mapBackendPostToPin(detail, liveUser?.username ?? null);
        return [
          {
            ...freshPin,
            comments: mappedComments,
          },
          ...prev,
        ];
      }
      return prev.map((pin) => {
        if (pin.id !== pinId) return pin;
        const refreshed = detail
          ? mapBackendPostToPin(detail, liveUser?.username ?? null, pin)
          : pin;
        return {
          ...refreshed,
          comments:
            detail || mappedComments.length > 0 ? mappedComments : pin.comments,
        };
      });
    });
  };

  const handleToggleLike = async (pinId: string) => {
    if (!requireAuth('like posts')) return;
    playReactionSound();
    setPins((prev) =>
      prev.map((pin) => {
        if (pin.id !== pinId) return pin;
        const nextLiked = !pin.likedByMe;
        return {
          ...pin,
          likedByMe: nextLiked,
          likes: Math.max(0, pin.likes + (nextLiked ? 1 : -1)),
        };
      })
    );
    if (liveUser) {
      await toggleLikeLivePost(pinId, liveUser.username);
    }
  };

  const handleToggleSaveToBoard = async (boardId: string, pinId: string) => {
    if (!requireAuth('save posts to boards')) return;
    const result = togglePinSavedInBoard(boards, boardId, pinId);
    setBoards(result.boards);
    setPins((prev) =>
      prev.map((p) =>
        p.id === pinId
          ? { ...p, saves: Math.max(0, p.saves + (result.added ? 1 : -1)) }
          : p
      )
    );
    const boardName = boards.find((b) => b.id === boardId)?.name ?? 'Board';
    showToast(result.added ? `Saved to ${boardName}` : `Removed from ${boardName}`);
    if (liveUser) {
      await toggleBookmarkLivePost(pinId);
    }
  };

  const handleQuickSave = (pinId: string) => {
    const targetBoard = boards[0];
    if (!targetBoard) return;
    handleToggleSaveToBoard(targetBoard.id, pinId);
  };

  const handleAddComment = async (
    pinId: string,
    text: string,
    stickerUrl?: string,
    imageUrl?: string
  ) => {
    if (!requireAuth('comment on posts')) return;
    if (me.locked && !hasAdminAccess(me, Boolean(liveUser))) {
      showToast('Your account is locked (read-only). Submit an appeal to restore access.');
      return;
    }
    const tempId = `c-${Date.now()}`;
    setPins((prev) =>
      prev.map((p) =>
        p.id === pinId
          ? {
              ...p,
              comments: [
                ...p.comments,
                {
                  id: tempId,
                  authorId: me.id,
                  authorName: me.name,
                  authorHandle: me.handle,
                  text,
                  stickerUrl,
                  imageUrl,
                  createdAt: 'just now',
                },
              ],
            }
          : p
      )
    );

    if (liveUser) {
      let uploadedImage: string | null = null;
      if (imageUrl) {
        uploadedImage = imageUrl.startsWith('data:')
          ? await uploadImageDataUrl(imageUrl)
          : imageUrl;
        if (!uploadedImage) {
          showToast('Could not upload comment image. Try a smaller photo.');
        }
      }

      const encoded = encodeStickerMessage(text, stickerUrl);
      if (imageUrl && !uploadedImage && !encoded) {
        setPins((prev) =>
          prev.map((p) =>
            p.id === pinId
              ? { ...p, comments: p.comments.filter((c) => c.id !== tempId) }
              : p
          )
        );
        return;
      }

      const res = await createLiveComment(
        pinId,
        liveUser.username,
        encoded,
        uploadedImage
      );
      if (res.ok && res.data) {
        const mapped = mapBackendCommentToPinComment(res.data, makersById);
        setPins((prev) =>
          prev.map((p) =>
            p.id === pinId
              ? {
                  ...p,
                  comments: p.comments.map((c) => (c.id === tempId ? mapped : c)),
                }
              : p
          )
        );
      } else if (!res.ok) {
        showToast(res.error || 'Could not post comment.');
      }
    }
  };

  const handleToggleFollow = async (makerId: string) => {
    if (!requireAuth('follow makers')) return;
    const target =
      makersById[makerId] ||
      makers.find((m) => m.handle.toLowerCase() === makerId.toLowerCase());
    if (!target) return;
    const wasFollowing = Boolean(target.following);
    const nextFollowing = !wasFollowing;
    const prevRel = getRelationshipStatus(me, target);
    const myHandle = me.handle;
    const myHandleLower = myHandle.toLowerCase();
    const targetHandleLower = target.handle.toLowerCase();

    setMakers((prev) =>
      prev.map((m) => {
        if (m.id === target.id) {
          const existingFollowers = m.followers ?? [];
          const nextFollowers = nextFollowing
            ? existingFollowers.some((h) => h.toLowerCase() === myHandleLower)
              ? existingFollowers
              : [...existingFollowers, myHandle]
            : existingFollowers.filter((h) => h.toLowerCase() !== myHandleLower);
          const currentCount = m.followersCount ?? existingFollowers.length;
          return {
            ...m,
            following: nextFollowing,
            followers: nextFollowers,
            followersCount: Math.max(0, currentCount + (nextFollowing ? 1 : -1)),
          };
        }
        if (m.id === currentUserId) {
          const existingFollowing = m.followingHandles ?? [];
          const nextList = nextFollowing
            ? existingFollowing.some((h) => h.toLowerCase() === targetHandleLower)
              ? existingFollowing
              : [...existingFollowing, target.handle]
            : existingFollowing.filter((h) => h.toLowerCase() !== targetHandleLower);
          const currentCount = m.followingCount ?? existingFollowing.length;
          return {
            ...m,
            followingHandles: nextList,
            followingCount: Math.max(0, currentCount + (nextFollowing ? 1 : -1)),
          };
        }
        return m;
      })
    );
    if (nextFollowing && prevRel === 'follows_you') {
      showToast(`You and @${target.handle} are now friends!`);
    }
    if (liveUser && target.backendId) {
      await toggleFollowLiveUser(target.backendId, liveUser.id, wasFollowing);
    }
  };

  const handleOpenPublicProfile = (idOrHandle: string) => {
    const target =
      makersById[idOrHandle] ||
      makers.find((m) => m.handle.toLowerCase() === idOrHandle.toLowerCase());
    const resolvedHandle = target?.handle || idOrHandle;
    if (activeView !== 'public-profile') {
      setPreviousView(activeView);
    }
    setPublicProfileHandle(resolvedHandle);
    setActiveView('public-profile');
    setActivePinId(null);
    setMobileOnlineOpen(false);
  };

  const handlePublishStory = async (payload: {
    imageUrl?: string;
    text?: string;
    stickerUrl?: string;
    bgPreset: StoryBgPreset;
  }) => {
    if (!requireAuth('post a story')) return;
    let resolvedImageUrl = payload.imageUrl;
    if (resolvedImageUrl && resolvedImageUrl.startsWith('data:') && liveUser) {
      const uploaded = await uploadImageDataUrl(resolvedImageUrl).catch(() => null);
      if (uploaded) {
        resolvedImageUrl = uploaded;
      }
    }
    const now = Date.now();
    const nextStory: StudioStory = {
      id: `st-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      authorHandle: me.handle,
      authorName: me.name,
      authorId: me.id,
      ...(resolvedImageUrl ? { imageUrl: resolvedImageUrl } : {}),
      ...(payload.text ? { text: payload.text } : {}),
      ...(payload.stickerUrl ? { stickerUrl: payload.stickerUrl } : {}),
      bgPreset: payload.bgPreset,
      createdAtMs: now,
      expiresAtMs: now + STORY_TTL_MS,
    };
    setStories((prev) => {
      const next = [...prev, nextStory];
      saveLocalStories(next, deletedStoryIdsRef.current);
      return next;
    });
    if (liveUser) {
      void sendChatMessageRest({
        room: STUDIO_STORIES_ROOM,
        author: liveUser.username,
        body: encodeStoryEvent(nextStory),
      }).catch(() => {});
    }
    showToast('Added to your story.');
  };

  const handleDeleteStory = (storyId: string) => {
    deletedStoryIdsRef.current.add(storyId);
    setStories((prev) => {
      const next = prev.filter((s) => s.id !== storyId);
      saveLocalStories(next, deletedStoryIdsRef.current);
      return next;
    });
    if (liveUser) {
      void sendChatMessageRest({
        room: STUDIO_STORIES_ROOM,
        author: liveUser.username,
        body: encodeStoryDeleteEvent(storyId),
      }).catch(() => {});
    }
    showToast('Story removed.');
  };

  const handleMarkStoryViewed = useCallback(
    (storyId: string) => {
      setViewedStoryIds((prev) => {
        if (storyId in prev) return prev;
        const next = { ...prev, [storyId]: Date.now() };
        saveViewedStoryIds(next, me.handle);
        return next;
      });
    },
    [me.handle]
  );

  const handleReplyToStory = (
    authorHandle: string,
    replyText: string,
    story: StudioStory
  ) => {
    if (!requireAuth('reply to stories')) return;
    const targetMaker = makersWithActivityByHandle[authorHandle.trim().toLowerCase()];
    const participantKey = targetMaker?.id ?? authorHandle;
    const roomId = liveUser
      ? makeDmRoomId(liveUser.username, authorHandle)
      : dmThreadsRef.current.find(
          (t) =>
            t.participantId.toLowerCase() === participantKey.toLowerCase() ||
            t.participantId.toLowerCase() === authorHandle.toLowerCase()
        )?.id ?? `dm-${authorHandle}-${Date.now()}`;

    const exists = dmThreadsRef.current.some(
      (t) => t.id.toLowerCase() === roomId.toLowerCase()
    );
    if (!exists) {
      setDmThreads((prev) => [
        {
          id: roomId,
          participantId: participantKey,
          unreadCount: 0,
          messages: [],
        },
        ...prev,
      ]);
    }
    const snippet = story.text ? ` ("${story.text.slice(0, 36)}")` : '';
    void handleSendDm(roomId, {
      text: `Replied to your story${snippet}: ${replyText}`,
    });
    showToast(`Reply sent to @${authorHandle}`);
  };

  const handleUpdateMyAvatarSticker = async (stickerUrl: string) => {
    if (!requireAuth('change your avatar')) return;
    setMakers((prev) =>
      prev.map((m) =>
        m.id === currentUserId
          ? { ...m, avatarSticker: stickerUrl, avatarImageUrl: undefined }
          : m
      )
    );
    showToast('Updated studio avatar');
    if (liveUser) {
      await updateLiveProfile(liveUser.id, { avatar: stickerUrl });
    }
  };

  const handleUpdateMyAvatarPhoto = async (avatarUrl: string) => {
    if (!requireAuth('change your avatar')) return;
    setMakers((prev) =>
      prev.map((m) =>
        m.id === currentUserId
          ? { ...m, avatarImageUrl: avatarUrl, avatarSticker: undefined }
          : m
      )
    );
    if (liveUser) {
      const res = await updateLiveProfile(liveUser.id, { avatar: avatarUrl });
      if (res.ok && res.data) {
        setLiveUser(res.data);
      }
    }
  };

  const handleUpdateDisplayBadge = async (badgeId: string | null) => {
    if (!requireAuth('change your display badge')) return;
    setMakers((prev) =>
      prev.map((m) =>
        m.id === currentUserId ? { ...m, displayBadge: badgeId } : m
      )
    );
    if (liveUser) {
      const res = await updateLiveProfile(liveUser.id, { displayBadge: badgeId });
      if (res.ok && res.data) {
        setLiveUser(res.data);
      }
    }
  };

  const handleDeleteAccount = async (): Promise<boolean> => {
    if (!liveUser) return false;
    const deleted = await deleteLiveAccount(liveUser.id);
    if (deleted) {
      handleSignOut();
      setActiveView('explore');
      showToast('Account deleted.');
      return true;
    }
    return false;
  };

  const handleCreatePin = async (data: {
    title: string;
    note: string;
    category: ProgressPin['category'];
    aspectRatio: ProgressPin['aspectRatio'];
    visualType: ProgressPin['visualType'];
    imageUrl?: string;
    extraImages?: string[];
    stickerUrl?: string;
    specimenVariant?: ProgressPin['specimenVariant'];
    tags: string[];
  }) => {
    if (!requireAuth('publish a post')) return;
    if (me.locked && !hasAdminAccess(me, Boolean(liveUser))) {
      showToast('Your account is locked (read-only). Submit an appeal to restore access.');
      return;
    }
    if (liveUser) {
      const uploadOne = async (raw?: string): Promise<string | null> => {
        if (!raw) return null;
        if (!raw.startsWith('data:')) return raw;
        return uploadImageDataUrl(raw);
      };

      const [coverUrl, ...uploadedExtras] = await Promise.all([
        uploadOne(data.imageUrl),
        ...(data.extraImages ?? []).map((u) => uploadOne(u)),
      ]);
      const validExtras = uploadedExtras.filter((u): u is string => Boolean(u));
      const bodyWithSticker = encodeStickerMessage(data.note, data.stickerUrl);
      const res = await createLivePost({
        author: liveUser.username,
        title: data.title,
        content: buildSafeRichPostHtml(bodyWithSticker, validExtras),
        cover: coverUrl,
        excerpt: data.note.slice(0, 140),
        category: data.category,
      });

      if (!res.ok) {
        showToast(res.error);
        return;
      }

      const mappedPin = mapBackendPostToPin(res.post, liveUser.username);
      const mergedTags = Array.from(
        new Set([...(mappedPin.tags ?? []), ...(data.tags ?? [])])
      );
      setPins((prev) => [{ ...mappedPin, tags: mergedTags }, ...prev]);
      setActiveView('explore');
      setActiveCategory('all');
      showToast('Published to progressing.online');
      return;
    }

    const demoGallery = [data.imageUrl, ...(data.extraImages ?? [])].filter(
      (u): u is string => Boolean(u)
    );
    const newPin: ProgressPin = {
      id: `pin-${Date.now()}`,
      title: data.title,
      note: data.note,
      category: data.category,
      authorId: me.id,
      createdAt: 'just now',
      timestampMs: Date.now(),
      visualType: data.visualType,
      imageUrl: data.imageUrl,
      galleryImages: demoGallery.length > 0 ? demoGallery : undefined,
      stickerUrl: data.stickerUrl,
      aspectRatio: data.aspectRatio,
      specimenVariant: data.specimenVariant,
      specimenMeta:
        data.visualType === 'specimen'
          ? {
              primaryLabel: data.title,
              secondaryLabel: `@${me.handle} · ${data.category}`,
              swatches: ['#F6F4F0', '#FFFFFF', '#E4DFD5', preferences.accentColor, '#181715'],
              codeLine: `log('${data.title.slice(0, 28)}');`,
            }
          : undefined,
      likes: 1,
      likedByMe: true,
      saves: 0,
      comments: [],
      tags: data.tags,
    };

    setPins((prev) => [newPin, ...prev]);
    setActiveView('explore');
    setActiveCategory('all');
    showToast('Published progress pin');
  };

  const handleDeletePin = async (pinId: string) => {
    if (!requireAuth('delete posts')) return;
    setActivePinId((curr) => (curr === pinId ? null : curr));
    setPins((prev) => prev.filter((p) => p.id !== pinId));
    setBoards((prev) =>
      prev.map((b) => ({ ...b, pinIds: b.pinIds.filter((id) => id !== pinId) }))
    );
    if (liveUser) {
      const ok = await deleteLivePost(pinId);
      showToast(ok ? 'Deleted entry' : 'Could not delete from server');
    } else {
      showToast('Deleted pin');
    }
  };

  const handleUpdateMemberRole = async (makerId: string, adminRole: string) => {
    if (!requireAuth('edit member roles')) return false;
    const target = makers.find((m) => m.id === makerId);
    if (!target) return false;
    const prevRole = target.adminRole;
    const nextRole = adminRole || undefined;
    setMakers((prev) =>
      prev.map((m) => (m.id === makerId ? { ...m, adminRole: nextRole } : m))
    );
    if (liveUser && target.backendId) {
      const res = await updateLiveProfile(target.backendId, { adminRole: nextRole ?? null });
      if (!res.ok) {
        setMakers((prev) =>
          prev.map((m) => (m.id === makerId ? { ...m, adminRole: prevRole } : m))
        );
        showToast(res.error || 'Server denied role update');
        return false;
      }
      showToast(`Updated @${target.handle} role to ${nextRole || 'member'}`);
      return true;
    }
    showToast(`Updated @${target.handle} role to ${nextRole || 'member'}`);
    return true;
  };

  const broadcastAdminState = (next: GlobalAdminState) => {
    const merged = mergeGlobalAdminState(adminStateRef.current, next);
    adminStateRef.current = merged;
    saveGlobalAdminState(merged);
    setAdminState(merged);
    if (liveUser) {
      void sendChatMessageRest({
        room: STUDIO_STORIES_ROOM,
        author: liveUser.username,
        body: encodeAdminStateEvent(merged),
      }).catch(() => {});
    }
  };

  const handleToggleMemberBadge = async (makerId: string, badgeId: string) => {
    if (!requireAuth('edit member badges')) return false;
    const target = makers.find((m) => m.id === makerId);
    if (!target) return false;
    const prevBadges = target.badges ?? [];
    const hasBadge = prevBadges.includes(badgeId);
    const nextBadges = hasBadge
      ? prevBadges.filter((b) => b !== badgeId)
      : [...prevBadges, badgeId];
    const badgeLabel = BADGE_DEFINITIONS[badgeId]?.label ?? badgeId;
    setMakers((prev) =>
      prev.map((m) => (m.id === makerId ? { ...m, badges: nextBadges } : m))
    );
    if (liveUser && target.backendId) {
      const res = await updateLiveProfile(target.backendId, { badges: nextBadges });
      if (!res.ok) {
        setMakers((prev) =>
          prev.map((m) => (m.id === makerId ? { ...m, badges: prevBadges } : m))
        );
        showToast(res.error || 'Server denied badge update');
        return false;
      }
    }
    if (!hasBadge) {
      const notifyPayload: AdminNotifyPayload = {
        id: `badge-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: 'badge',
        header: `You've been awarded "${badgeLabel}"!`,
        badgeId,
        badgeLabel,
        recipients: [normalizeHandleKey(target.handle)],
        actorHandle: normalizeHandleKey(me.handle) || 'progress',
        actorName: me.name,
        createdAtMs: Date.now(),
      };
      ingestAdminNotifyList([notifyPayload], true);
      if (liveUser) {
        void sendChatMessageRest({
          room: STUDIO_STORIES_ROOM,
          author: liveUser.username,
          body: encodeAdminNotifyEvent(notifyPayload),
        }).catch(() => {});
      }
      if (!isNotifyTargetedToHandle(notifyPayload, me.handle)) {
        showToast(`Awarded "${badgeLabel}" to @${target.handle}`);
      }
    } else {
      showToast(`Removed "${badgeLabel}" from @${target.handle}`);
    }
    return true;
  };

  const handleToggleMemberLock = (
    makerId: string,
    locked: boolean,
    reason?: string
  ) => {
    if (!requireAuth('lock members')) return;
    const target = makers.find((m) => m.id === makerId);
    if (!target) return;
    if (liveUser && target.backendId) {
      void toggleBackendUserLock(target.backendId, locked).catch(() => {});
    }
    const key = normalizeHandleKey(target.handle);
    const prevEntry = adminStateRef.current.moderation[key];
    const now = Date.now();
    broadcastAdminState({
      ...adminStateRef.current,
      moderation: {
        ...adminStateRef.current.moderation,
        [key]: {
          ...prevEntry,
          locked,
          reason: locked ? reason : prevEntry?.banned ? prevEntry.reason : undefined,
          updatedAtMs: now,
          updatedBy: me.handle,
        },
      },
      updatedAtMs: now,
    });
    showToast(locked ? `Locked @${target.handle}` : `Unlocked @${target.handle}`);
  };

  const handleToggleMemberBan = (
    makerId: string,
    banned: boolean,
    reason?: string
  ) => {
    if (!requireAuth('ban members')) return;
    const target = makers.find((m) => m.id === makerId);
    if (!target) return;
    if (liveUser && target.backendId) {
      void (banned
        ? banBackendUser(target.backendId)
        : unbanBackendUser(target.backendId)
      ).catch(() => {});
    }
    const key = normalizeHandleKey(target.handle);
    const prevEntry = adminStateRef.current.moderation[key];
    const now = Date.now();
    broadcastAdminState({
      ...adminStateRef.current,
      moderation: {
        ...adminStateRef.current.moderation,
        [key]: {
          ...prevEntry,
          banned,
          reason: banned ? reason : prevEntry?.locked ? prevEntry.reason : undefined,
          updatedAtMs: now,
          updatedBy: me.handle,
        },
      },
      updatedAtMs: now,
    });
    showToast(banned ? `Banned @${target.handle}` : `Unbanned @${target.handle}`);
  };

  const handleUpdateMaintenance = (enabled: boolean) => {
    if (!requireAuth('toggle maintenance mode')) return;
    if (!isOwnerRole(me, Boolean(liveUser))) {
      showToast('Only the owner can toggle maintenance mode.');
      return;
    }
    if (liveUser) {
      void setBackendMaintenance(enabled).catch(() => {});
    }
    const now = Date.now();
    broadcastAdminState({
      ...adminStateRef.current,
      maintenance: {
        enabled,
        updatedAtMs: now,
        updatedBy: me.handle,
      },
      updatedAtMs: now,
    });
    showToast(enabled ? 'Maintenance mode enabled' : 'Maintenance mode disabled');
  };

  const handleUpdateAnnouncement = (
    announcement: {
      enabled: boolean;
      title: string;
      body?: string;
      tone: AnnouncementTone;
      dismissible: boolean;
    } | null
  ) => {
    if (!requireAuth('update hint pop up')) return;
    const now = Date.now();
    const nextAnn = announcement
      ? {
          id: `ann-${now}`,
          ...announcement,
          tone: normalizeHintColor(announcement.tone),
          updatedAtMs: now,
          updatedBy: me.handle,
        }
      : {
          id: `ann-cleared-${now}`,
          title: '',
          body: '',
          tone: 'blue' as AnnouncementTone,
          dismissible: true,
          enabled: false,
          updatedAtMs: now,
          updatedBy: me.handle,
        };
    if (nextAnn.enabled) {
      setDismissedAnnouncementId(null);
      saveDismissedAnnouncementId(null);
    }
    broadcastAdminState({
      ...adminStateRef.current,
      announcement: nextAnn,
      updatedAtMs: now,
    });
    showToast(nextAnn.enabled ? 'Hint pop up published' : 'Hint pop up cleared');
  };

  const handleSendAdminNotification = (payload: {
    header: string;
    body?: string;
    recipients: 'everyone' | string[];
    asSystem?: boolean;
  }) => {
    if (!requireAuth('send notifications')) return;
    const senderIsOwner = isOwnerRole(me, Boolean(liveUser));
    const myHandleKey = normalizeHandleKey(me.handle) || 'progress';

    if (payload.recipients === 'everyone' && !senderIsOwner) {
      const existingUntil = everyoneCooldowns[myHandleKey] ?? 0;
      if (existingUntil > Date.now()) {
        showToast('@everyone is still on cooldown. Pick individual users instead.');
        return;
      }
      const nextUntil = Date.now() + EVERYONE_NOTIFY_COOLDOWN_MS;
      const updatedMap = saveNotifyEveryoneCooldown(myHandleKey, nextUntil);
      setEveryoneCooldowns(updatedMap);
    }

    const notif: AdminNotifyPayload = {
      id: `adm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      kind: 'broadcast',
      header: payload.header.trim(),
      ...(payload.body?.trim() ? { body: payload.body.trim() } : {}),
      recipients:
        payload.recipients === 'everyone'
          ? 'everyone'
          : payload.recipients.map(normalizeHandleKey),
      actorHandle: myHandleKey,
      actorName: me.name,
      asSystem: senderIsOwner ? Boolean(payload.asSystem) : false,
      createdAtMs: Date.now(),
    };
    ingestAdminNotifyList([notif], true);
    if (liveUser) {
      void sendChatMessageRest({
        room: STUDIO_STORIES_ROOM,
        author: liveUser.username,
        body: encodeAdminNotifyEvent(notif),
      }).catch(() => {});
    }
    if (!isNotifyTargetedToHandle(notif, me.handle)) {
      showToast(
        notif.recipients === 'everyone'
          ? 'Notification sent to @everyone'
          : `Notification sent to ${notif.recipients.length} ${
              notif.recipients.length === 1 ? 'user' : 'users'
            }`
      );
    }
  };

  const handleSubmitReport = (payload: {
    targetType: ReportTargetType;
    targetId: string;
    targetLabel: string;
    targetHandle?: string;
    reason: string;
    details?: string;
  }) => {
    if (!requireAuth('submit a report')) return;
    const report: UserReport = {
      id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      targetType: payload.targetType,
      targetId: payload.targetId,
      targetLabel: payload.targetLabel,
      targetHandle: payload.targetHandle,
      reason: payload.reason,
      details: payload.details,
      reporterHandle: normalizeHandleKey(me.handle) || 'guest',
      source: 'local',
      status: 'open',
      createdAtMs: Date.now(),
    };
    setReports((prev) => {
      const next = [report, ...prev];
      reportsRef.current = next;
      saveUserReports(next);
      return next;
    });
    if (liveUser) {
      if (payload.targetType === 'chat') {
        void submitBackendChatReport({
          messageId: payload.targetId,
          author: payload.targetHandle || '',
          body: payload.details || payload.targetLabel,
          room: activeLiveChannelId || 'global',
          reason: payload.reason,
        }).catch(() => {});
      }
      void sendChatMessageRest({
        room: STUDIO_STORIES_ROOM,
        author: liveUser.username,
        body: encodeUserReportEvent(report),
      }).catch(() => {});
    }
    showToast('Report submitted to moderators');
  };

  const handleUpdateReportStatus = (reportId: string, status: ReportStatus) => {
    if (!requireAuth('update reports')) return;
    const target = reportsRef.current.find((r) => r.id === reportId);
    const resolvedAtMs = Date.now();
    setReports((prev) => {
      const next = prev.map((r) =>
        r.id === reportId
          ? { ...r, status, resolvedAtMs, resolvedBy: me.handle }
          : r
      );
      reportsRef.current = next;
      saveUserReports(next);
      return next;
    });
    if (liveUser) {
      if (target?.source === 'backend' && (status === 'resolved' || status === 'dismissed')) {
        const rawId = reportId.replace(/^bchat-/, '');
        void updateBackendChatReport(
          rawId,
          status === 'resolved' ? 'resolve' : 'ignore'
        ).catch(() => {});
      }
      void sendChatMessageRest({
        room: STUDIO_STORIES_ROOM,
        author: liveUser.username,
        body: encodeReportStatusEvent({
          reportId,
          status,
          resolvedAtMs,
          resolvedBy: me.handle,
        }),
      }).catch(() => {});
    }
    showToast(`Report marked ${status}`);
  };

  const broadcastGlobalPromptConfig = (patch: Partial<GlobalPromptConfig>) => {
    const nextCfg: GlobalPromptConfig = {
      ...(globalPromptConfigRef.current ?? {}),
      ...patch,
      updatedAtMs: Date.now(),
    };
    globalPromptConfigRef.current = nextCfg;
    saveGlobalPromptConfig(nextCfg);
    if (liveUser) {
      void sendChatMessageRest({
        room: STUDIO_STORIES_ROOM,
        author: liveUser.username,
        body: encodePromptConfigEvent(nextCfg),
      }).catch(() => {});
    }
  };

  const handleUpdateDailyPrompt = (prompt: string | null) => {
    if (!requireAuth('update the daily prompt')) return;
    setLiveDailyPrompt(prompt);
    broadcastGlobalPromptConfig({ dailyPrompt: prompt });
    showToast(prompt ? 'Updated daily prompt' : 'Reset daily prompt to default');
  };

  const handleUpdatePreferences = (patch: Partial<StudioPreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
    if (
      patch.showEvent !== undefined ||
      patch.showQAPrompt !== undefined ||
      patch.showPrompt2 !== undefined
    ) {
      broadcastGlobalPromptConfig({
        ...(patch.showEvent !== undefined ? { showEvent: patch.showEvent } : {}),
        ...(patch.showQAPrompt !== undefined ? { showQAPrompt: patch.showQAPrompt } : {}),
        ...(patch.showPrompt2 !== undefined ? { showPrompt2: patch.showPrompt2 } : {}),
        ...(patch.showPromptBanner !== undefined
          ? { showPromptBanner: patch.showPromptBanner }
          : {}),
      });
      if (patch.showEvent !== undefined) {
        showToast(
          patch.showEvent
            ? 'Event enabled for everyone'
            : 'Event disabled for everyone'
        );
      } else if (patch.showQAPrompt !== undefined) {
        showToast(
          patch.showQAPrompt
            ? 'Q&A enabled for everyone'
            : 'Q&A disabled for everyone'
        );
      } else if (patch.showPrompt2 !== undefined) {
        showToast(
          patch.showPrompt2
            ? 'Watch Together card enabled for everyone'
            : 'Watch Together card disabled for everyone'
        );
      }
    }
  };

  const handleCreateBoard = (name: string, description: string) => {
    if (!requireAuth('create boards')) return;
    const newBoard: SavedBoard = {
      id: `board-${Date.now()}`,
      name,
      description,
      pinIds: [],
      updatedAt: 'just now',
    };
    setBoards((prev) => [newBoard, ...prev]);
    showToast(`Created board "${name}"`);
  };

  const handleOpenDMWithMaker = async (makerId: string) => {
    if (!requireAuth('send direct messages')) return;
    if (liveUser) {
      markUserRealtimeOnline(liveUser.username);
    }
    const makerLower = makerId.toLowerCase();
    const targetRoomId = liveUser
      ? makeDmRoomId(liveUser.username, makerId)
      : undefined;
    const existing = dmThreads.find(
      (t) =>
        t.participantId.toLowerCase() === makerLower ||
        (targetRoomId && t.id.toLowerCase() === targetRoomId.toLowerCase())
    );
    if (existing) {
      setActiveDmThreadId(existing.id);
      markActiveDmRead(existing.id, true);
      if (liveUser) {
        const [msgs, convs] = await Promise.all([
          fetchRoomMessages(existing.id, 50),
          fetchConversations(),
        ]);
        const matchingConv = convs.find(
          (c) => c.room.toLowerCase() === existing.id.toLowerCase()
        );
        const hydrated = mapBackendConversationToDmThread(
          matchingConv ?? { room: existing.id, with: existing.participantId || makerId },
          msgs,
          liveUser.username
        );
        setDmThreads((prev) =>
          sortDmThreadsByRecency(
            prev.map((t) =>
              t.id.toLowerCase() === existing.id.toLowerCase()
                ? mergeDmThreadReadState(t, { ...hydrated, unreadCount: 0 })
                : t
            )
          )
        );
        syncDmStreakFromThreadMessages(
          existing.participantId || makerId,
          hydrated.messages,
          liveUser.username
        );
      }
    } else {
      const created: DirectThread = {
        id: targetRoomId ?? `dm-${makerId}-${Date.now()}`,
        participantId: makerId,
        unreadCount: 0,
        messages: [],
      };
      setDmThreads((prev) => [created, ...prev]);
      setActiveDmThreadId(created.id);
      if (liveUser && targetRoomId) {
        markActiveDmRead(targetRoomId, true);
        const [msgs, convs] = await Promise.all([
          fetchRoomMessages(targetRoomId, 50),
          fetchConversations(),
        ]);
        const matchingConv = convs.find(
          (c) => c.room.toLowerCase() === targetRoomId.toLowerCase()
        );
        if (msgs.length > 0 || matchingConv) {
          const hydrated = mapBackendConversationToDmThread(
            matchingConv ?? { room: targetRoomId, with: makerId },
            msgs,
            liveUser.username
          );
          setDmThreads((prev) =>
            sortDmThreadsByRecency(
              prev.map((t) =>
                t.id.toLowerCase() === targetRoomId.toLowerCase()
                  ? mergeDmThreadReadState(t, { ...hydrated, unreadCount: 0 })
                  : t
              )
            )
          );
          syncDmStreakFromThreadMessages(makerId, hydrated.messages, liveUser.username);
        }
      }
    }
    setActiveView('dms');
    setSelectedMakerId(null);
    setMobileOnlineOpen(false);
  };
  openDmRef.current = (makerId: string) => {
    void handleOpenDMWithMaker(makerId);
  };

  const handleSelectChannel = async (channelId: string) => {
    setActiveLiveChannelId(channelId);
    setChannels((prev) =>
      prev.map((c) => (c.id === channelId ? { ...c, unreadCount: 0 } : c))
    );
    if (liveUser) {
      const msgs = await fetchRoomMessages(channelId, 50);
      setChannelMessages((prev) => {
        const others = prev.filter((m) => m.channelId !== channelId);
        return [
          ...others,
          ...msgs.map((m) => mapBackendMessageToChannelMessage(m, liveUser.username)),
        ];
      });
      markRoomRead(channelId);
    }
  };

  const handleSendTyping = useCallback(
    (targetRoom?: string, isTyping = true) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const roomToSend =
        targetRoom ||
        (activeView === 'dms' ? activeDmThreadId : activeLiveChannelId) ||
        undefined;
      if (!isTyping) {
        lastTypingSentRef.current = 0;
        ws.send(
          JSON.stringify({
            type: 'typing',
            isTyping: false,
            ...(roomToSend ? { room: roomToSend } : {}),
          })
        );
        return;
      }
      const now = Date.now();
      if (now - lastTypingSentRef.current < 1200) return;
      lastTypingSentRef.current = now;
      ws.send(
        JSON.stringify({
          type: 'typing',
          isTyping: true,
          ...(roomToSend ? { room: roomToSend } : {}),
        })
      );
    },
    [activeView, activeDmThreadId, activeLiveChannelId]
  );

  const dispatchLiveChannelSend = async (
    channelId: string,
    tempId: string,
    payload: ChatSendPayload
  ) => {
    const user = liveUserRef.current;
    if (!user) return;
    const combined = payload.codeSnippet
      ? `${payload.text}\n\`\`\`\n${payload.codeSnippet}\n\`\`\``
      : payload.text;
    const body = payload.watchInvite
      ? encodeWatchInvite(payload.watchInvite)
      : payload.songData
      ? `🎵 ${payload.songData.name} — ${payload.songData.artists}`
      : payload.gameData
      ? `🎮 ${payload.gameData.prompt}`
      : encodeStickerMessage(combined, payload.stickerUrl);
    const wirePayload = {
      type: 'send' as const,
      body,
      image: payload.imageUrl || null,
      replyTo: payload.replyTo || null,
      ...(payload.songData ? { msgType: 'song' as const, songData: payload.songData } : {}),
      ...(payload.gameData ? { msgType: 'game' as const, gameData: payload.gameData } : {}),
    };

    const failChannelSend = (reason = 'Not sent') => {
      if (pendingSendTimersRef.current[tempId]) {
        window.clearTimeout(pendingSendTimersRef.current[tempId]);
        delete pendingSendTimersRef.current[tempId];
      }
      setChannelMessages((prev) =>
        prev.map((m) =>
          m.id === tempId
            ? { ...m, deliveryStatus: 'failed' as const, errorText: reason }
            : m
        )
      );
      showToast(reason === 'Not sent' ? "Couldn't send message right now." : reason);
    };

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      failChannelSend('Offline — not sent');
      return;
    }

    const sendChannelViaRest = async () => {
      try {
        const res = await sendChatMessageRest({
          room: channelId,
          author: user.username,
          body,
          image: wirePayload.image,
          replyTo: wirePayload.replyTo,
          msgType: wirePayload.msgType,
          songData: wirePayload.songData,
          gameData: wirePayload.gameData,
        });
        if (res.ok && res.data) {
          delete failedChannelPayloadsRef.current[tempId];
          const mapped = mapBackendMessageToChannelMessage(res.data, user.username);
          setChannelMessages((prev) =>
            prev.some((m) => m.id === mapped.id)
              ? prev.filter((m) => m.id !== tempId)
              : prev.map((m) =>
                  m.id === tempId ? { ...mapped, deliveryStatus: 'sent' as const } : m
                )
          );
          playSendSound();
        } else {
          failChannelSend(res.error || 'Not sent');
        }
      } catch {
        failChannelSend('Not sent');
      }
    };

    const ws = wsRef.current;
    if (
      ws &&
      ws.readyState === WebSocket.OPEN &&
      activeViewRef.current === 'channels' &&
      activeLiveChannelId === channelId
    ) {
      try {
        ws.send(JSON.stringify(wirePayload));
        playSendSound();
        pendingSendTimersRef.current[tempId] = window.setTimeout(async () => {
          delete pendingSendTimersRef.current[tempId];
          let stillPending = false;
          setChannelMessages((prev) => {
            stillPending = prev.some(
              (m) => m.id === tempId && m.deliveryStatus === 'sending'
            );
            return prev;
          });
          if (!stillPending) return;
          try {
            const recentMsgs = await fetchRoomMessages(channelId, 20);
            const matchedServer = [...recentMsgs]
              .reverse()
              .find(
                (m) =>
                  (m.author || '').toLowerCase() === user.username.toLowerCase() &&
                  (m.body || '') === body
              );
            if (matchedServer) {
              delete failedChannelPayloadsRef.current[tempId];
              const mapped = mapBackendMessageToChannelMessage(matchedServer, user.username);
              setChannelMessages((prev) =>
                prev.some((m) => m.id === mapped.id)
                  ? prev.filter((m) => m.id !== tempId)
                  : prev.map((m) =>
                      m.id === tempId ? { ...mapped, deliveryStatus: 'sent' as const } : m
                    )
              );
              return;
            }
          } catch {
            // Fall through to REST retry
          }
          await sendChannelViaRest();
        }, 2600);
        return;
      } catch {
        // Fall through to REST send
      }
    }

    await sendChannelViaRest();
  };

  const handleSendChannelMessage = async (
    channelId: string,
    payload: ChatSendPayload
  ) => {
    if (me.locked && !hasAdminAccess(me, Boolean(liveUser))) {
      showToast('Your account is locked (read-only). Submit an appeal to restore access.');
      return;
    }
    const hasContent = Boolean(
      payload.text?.trim() ||
        payload.stickerUrl ||
        payload.imageUrl ||
        payload.songData ||
        payload.gameData ||
        payload.watchInvite ||
        payload.codeSnippet?.trim()
    );
    if (!hasContent) return;

    const timeStr = formatClockTime(new Date().toISOString());
    if (liveUser) {
      const tempId = `opt-ch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      failedChannelPayloadsRef.current[tempId] = payload;
      setChannelMessages((prev) => [
        ...prev,
        {
          id: tempId,
          channelId,
          authorId: liveUser.username,
          text: payload.text,
          msgType: payload.songData ? 'song' : payload.gameData ? 'game' : 'text',
          codeSnippet: payload.codeSnippet,
          stickerUrl: payload.stickerUrl,
          imageUrl: payload.imageUrl,
          replyTo: payload.replyTo || undefined,
          songData: payload.songData,
          gameData: payload.gameData,
          watchInvite: payload.watchInvite,
          createdAt: timeStr,
          deliveryStatus: 'sending',
          reactions: [],
        },
      ]);
      await dispatchLiveChannelSend(channelId, tempId, payload);
      return;
    }

    playSendSound();
    setChannelMessages((prev) => [
      ...prev,
      {
        id: `cm-${Date.now()}`,
        channelId,
        authorId: me.id,
        text: payload.text,
        msgType: payload.songData ? 'song' : payload.gameData ? 'game' : 'text',
        codeSnippet: payload.codeSnippet,
        stickerUrl: payload.stickerUrl,
        imageUrl: payload.imageUrl,
        replyTo: payload.replyTo || undefined,
        songData: payload.songData,
        gameData: payload.gameData,
        watchInvite: payload.watchInvite,
        createdAt: timeStr,
        deliveryStatus: 'sent',
        reactions: [],
      },
    ]);
  };

  const handleRetryChannelMessage = async (channelId: string, messageId: string) => {
    const saved = failedChannelPayloadsRef.current[messageId];
    if (!saved) return;
    setChannelMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? { ...m, deliveryStatus: 'sending' as const, errorText: undefined }
          : m
      )
    );
    await dispatchLiveChannelSend(channelId, messageId, saved);
  };

  const handleRemoveFailedChannelMessage = (_channelId: string, messageId: string) => {
    delete failedChannelPayloadsRef.current[messageId];
    setChannelMessages((prev) => prev.filter((m) => m.id !== messageId));
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    playReactionSound();
    setChannelMessages((prev) =>
      prev.map((msg) =>
        msg.id === messageId
          ? { ...msg, reactions: toggleMessageReactionList(msg.reactions, emoji) }
          : msg
      )
    );
    if (
      liveUser &&
      !messageId.startsWith('opt-') &&
      !messageId.startsWith('cm-')
    ) {
      await reactChatMessage(messageId, emoji);
    }
  };

  const handleToggleDmReaction = async (
    threadId: string,
    messageId: string,
    emoji: string
  ) => {
    playReactionSound();
    setDmThreads((prev) =>
      prev.map((t) =>
        t.id.toLowerCase() === threadId.toLowerCase()
          ? {
              ...t,
              messages: t.messages.map((m) =>
                m.id === messageId
                  ? { ...m, reactions: toggleMessageReactionList(m.reactions, emoji) }
                  : m
              ),
            }
          : t
      )
    );
    if (
      liveUser &&
      !messageId.startsWith('opt-') &&
      !messageId.startsWith('dm-')
    ) {
      await reactChatMessage(messageId, emoji);
    }
  };

  const handleSelectDmThread = async (threadId: string) => {
    setActiveDmThreadId(threadId);
    markActiveDmRead(threadId, true);
    if (liveUser) {
      markUserRealtimeOnline(liveUser.username);
      const target = dmThreads.find(
        (t) => t.id.toLowerCase() === threadId.toLowerCase()
      );
      const [msgs, convs] = await Promise.all([
        fetchRoomMessages(threadId, 50),
        fetchConversations(),
      ]);
      const matchingConv = convs.find(
        (c) => c.room.toLowerCase() === threadId.toLowerCase()
      );
      if (target || matchingConv) {
        const hydrated = mapBackendConversationToDmThread(
          matchingConv ?? { room: threadId, with: target?.participantId || '' },
          msgs,
          liveUser.username
        );
        setDmThreads((prev) =>
          sortDmThreadsByRecency(
            prev.map((t) =>
              t.id.toLowerCase() === threadId.toLowerCase()
                ? mergeDmThreadReadState(t, { ...hydrated, unreadCount: 0 })
                : t
            )
          )
        );
        syncDmStreakFromThreadMessages(
          target?.participantId || hydrated.participantId,
          hydrated.messages,
          liveUser.username
        );
      }
    }
  };

  const handlePeerLastActive = useCallback(
    (makerId: string, lastActive: string, backendId?: string) => {
      const targetLower = makerId.trim().toLowerCase();
      if (!targetLower || !lastActive) return;
      setMakers((prev) => {
        let changed = false;
        const next = prev.map((m) => {
          if (
            m.id.toLowerCase() !== targetLower &&
            m.handle.toLowerCase() !== targetLower
          ) {
            return m;
          }
          const newest = pickNewestTimestamp(m.lastActive, lastActive);
          const nextBackendId = m.backendId || backendId;
          if (newest === m.lastActive && nextBackendId === m.backendId) {
            return m;
          }
          changed = true;
          return {
            ...m,
            lastActive: newest,
            backendId: nextBackendId,
          };
        });
        return changed ? next : prev;
      });
    },
    []
  );

  const syncDmStreakFromThreadMessages = (
    participantIdOrHandle: string,
    messages: DirectThread['messages'],
    myUsername: string
  ) => {
    const peer = makersByIdRef.current[participantIdOrHandle];
    const key = (peer?.handle || participantIdOrHandle || '').trim().toLowerCase();
    if (!key || messages.length === 0) return;
    const { nextMap, changed } = reconcileDmStreakFromMessages(
      dmStreaksRef.current,
      key,
      messages,
      [myUsername, 'me'],
      true,
      undefined,
      myUsername
    );
    if (changed) {
      dmStreaksRef.current = nextMap;
      setDmStreaks(nextMap);
    }
  };

  const recordDmStreakForThread = (
    threadId: string,
    side: DmStreakSide = 'me',
    explicitPeerHandle?: string
  ) => {
    const targetThread = dmThreadsRef.current.find(
      (t) => t.id.toLowerCase() === threadId.toLowerCase()
    );
    const lookupKey = targetThread?.participantId || explicitPeerHandle || '';
    const peer =
      makersByIdRef.current[lookupKey] ||
      Object.values(makersByIdRef.current).find(
        (m) => m.handle.toLowerCase() === lookupKey.toLowerCase()
      );
    const key = (peer?.handle || targetThread?.participantId || explicitPeerHandle || '')
      .trim()
      .toLowerCase();
    if (!key) return;
    const scope = liveUserRef.current?.username ?? null;
    const { nextMap, incremented } = advanceDmStreak(
      dmStreaksRef.current,
      key,
      side,
      undefined,
      scope
    );
    dmStreaksRef.current = nextMap;
    setDmStreaks(nextMap);
    if (incremented) {
      const nextDays = nextMap[key]?.days ?? 1;
      const label = peer?.handle
        ? `@${peer.handle}`
        : explicitPeerHandle
        ? `@${explicitPeerHandle}`
        : targetThread?.participantId || key;
      showToast(
        nextDays > 1
          ? `🔥 ${nextDays}-day message streak with ${label}!`
          : `🔥 You & ${label} unlocked a message streak!`
      );
    }
  };

  const recordDmStreakRef = useRef(recordDmStreakForThread);
  recordDmStreakRef.current = recordDmStreakForThread;

  const dispatchLiveDmSend = async (
    threadId: string,
    tempId: string,
    payload: ChatSendPayload
  ) => {
    const user = liveUserRef.current;
    if (!user) return;
    markUserRealtimeOnline(user.username);
    const body = payload.callLog
      ? encodeCallLog(payload.callLog)
      : payload.dmGame
      ? encodeDmGame(payload.dmGame)
      : payload.watchInvite
      ? encodeWatchInvite(payload.watchInvite)
      : payload.songData
      ? `🎵 ${payload.songData.name} — ${payload.songData.artists}`
      : payload.gameData
      ? `🎮 ${payload.gameData.prompt}`
      : encodeStickerMessage(payload.text, payload.stickerUrl);
    const wirePayload = {
      type: 'send' as const,
      body,
      image: payload.imageUrl || null,
      replyTo: payload.replyTo || null,
      ...(payload.songData ? { msgType: 'song' as const, songData: payload.songData } : {}),
      ...(payload.gameData
        ? { msgType: 'game' as const, gameData: payload.gameData }
        : payload.dmGame
        ? { msgType: 'game' as const }
        : {}),
    };

    const failDmSend = (reason = 'Not sent') => {
      if (pendingSendTimersRef.current[tempId]) {
        window.clearTimeout(pendingSendTimersRef.current[tempId]);
        delete pendingSendTimersRef.current[tempId];
      }
      setDmThreads((prev) =>
        markOptimisticDmMessageFailed(prev, threadId, tempId, reason)
      );
      showToast(reason === 'Not sent' ? "Couldn't send message right now." : reason);
    };

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      failDmSend('Offline — not sent');
      return;
    }

    const sendViaRestAndReconcile = async () => {
      try {
        const res = await sendChatMessageRest({
          room: threadId,
          author: user.username,
          body,
          image: wirePayload.image,
          replyTo: wirePayload.replyTo,
          msgType: wirePayload.msgType,
          songData: payload.songData,
          gameData: payload.gameData,
        });
        if (res.ok && res.data) {
          delete failedDmPayloadsRef.current[tempId];
          const sent = res.data;
          setDmThreads((prev) =>
            reconcileIncomingDmMessage(prev, sent, {
              currentUsername: user.username,
              isActivelyOpen:
                activeViewRef.current === 'dms' &&
                activeDmThreadIdRef.current.toLowerCase() === threadId.toLowerCase() &&
                !document.hidden,
              tempId,
            })
          );
          if (!payload.callLog) {
            recordDmStreakForThread(threadId, payload.senderIdOverride ? 'peer' : 'me');
            playSendSound();
          }
          scheduleQuickReceiptSync(threadId);
        } else {
          failDmSend(res.error || 'Not sent');
        }
      } catch {
        failDmSend('Not sent');
      }
    };

    const ws = wsRef.current;
    if (
      ws &&
      ws.readyState === WebSocket.OPEN &&
      activeViewRef.current === 'dms' &&
      activeDmThreadIdRef.current.toLowerCase() === threadId.toLowerCase()
    ) {
      try {
        ws.send(JSON.stringify(wirePayload));
        playSendSound();
        scheduleQuickReceiptSync(threadId);
        pendingSendTimersRef.current[tempId] = window.setTimeout(async () => {
          delete pendingSendTimersRef.current[tempId];
          const currentThread = dmThreadsRef.current.find(
            (t) => t.id.toLowerCase() === threadId.toLowerCase()
          );
          const stillSending = currentThread?.messages.some(
            (m) => m.id === tempId && m.deliveryStatus === 'sending'
          );
          if (!stillSending) return;
          try {
            const recentMsgs = await fetchRoomMessages(threadId, 20);
            const matchedServer = [...recentMsgs]
              .reverse()
              .find(
                (m) =>
                  (m.author || '').toLowerCase() === user.username.toLowerCase() &&
                  (m.body || '') === body
              );
            if (matchedServer) {
              delete failedDmPayloadsRef.current[tempId];
              setDmThreads((prev) =>
                reconcileIncomingDmMessage(prev, matchedServer, {
                  currentUsername: user.username,
                  isActivelyOpen:
                    activeViewRef.current === 'dms' &&
                    activeDmThreadIdRef.current.toLowerCase() === threadId.toLowerCase() &&
                    !document.hidden,
                  tempId,
                })
              );
              recordDmStreakForThread(threadId, payload.senderIdOverride ? 'peer' : 'me');
              scheduleQuickReceiptSync(threadId);
              return;
            }
          } catch {
            // Fallback to REST send below
          }
          await sendViaRestAndReconcile();
        }, 2600);
        return;
      } catch {
        // Fall back to REST send
      }
    }

    await sendViaRestAndReconcile();
  };

  const handleSendDm = async (threadId: string, payload: ChatSendPayload) => {
    if (me.locked && !hasAdminAccess(me, Boolean(liveUser))) {
      showToast('Your account is locked (read-only). Submit an appeal to restore access.');
      return;
    }
    const hasContent = Boolean(
      payload.text?.trim() ||
        payload.stickerUrl ||
        payload.imageUrl ||
        payload.songData ||
        payload.gameData ||
        payload.watchInvite ||
        payload.dmGame ||
        payload.callLog
    );
    if (!hasContent) return;

    if (liveUser) {
      const tempId = `opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();
      const targetThread = dmThreadsRef.current.find(
        (t) => t.id.toLowerCase() === threadId.toLowerCase()
      );
      failedDmPayloadsRef.current[tempId] = payload;
      setDmThreads((prev) =>
        appendOptimisticDmMessage(prev, {
          room: threadId,
          senderId: liveUser.username,
          tempId,
          nowIso,
          participantFallback: targetThread?.participantId,
          message: {
            text: payload.text,
            msgType: payload.songData
              ? 'song'
              : payload.gameData || payload.dmGame
              ? 'game'
              : 'text',
            stickerUrl: payload.stickerUrl,
            imageUrl: payload.imageUrl,
            replyTo: payload.replyTo || undefined,
            songData: payload.songData,
            gameData: payload.gameData,
            watchInvite: payload.watchInvite,
            dmGame: payload.dmGame,
            callLog: payload.callLog,
          },
        })
      );
      await dispatchLiveDmSend(threadId, tempId, payload);
      return;
    }

    playSendSound();

    const nowIso = new Date().toISOString();
    const timeStr = formatClockTime(nowIso);
    const msgId = `dm-msg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const targetThread = dmThreads.find(
      (t) => t.id.toLowerCase() === threadId.toLowerCase()
    );
    const targetParticipantLower = targetThread?.participantId.toLowerCase() ?? '';
    const peer = targetThread
      ? makersById[targetThread.participantId] ??
        Object.values(makersById).find(
          (m) =>
            m.id.toLowerCase() === targetParticipantLower ||
            m.handle.toLowerCase() === targetParticipantLower
        )
      : undefined;
    const effectiveSenderId = payload.senderIdOverride || me.id;
    const immediatelySeen = Boolean(payload.senderIdOverride || peer?.online);
    if (!payload.callLog) {
      recordDmStreakForThread(threadId, payload.senderIdOverride ? 'peer' : 'me');
    }

    setDmThreads((prev) => {
      const idx = prev.findIndex((t) => t.id.toLowerCase() === threadId.toLowerCase());
      if (idx < 0) return prev;
      const updated = {
        ...prev[idx],
        unreadCount: 0,
        messages: [
          ...prev[idx].messages,
          {
            id: msgId,
            senderId: effectiveSenderId,
            text: payload.text,
            msgType: payload.songData
              ? ('song' as const)
              : payload.gameData || payload.dmGame
              ? ('game' as const)
              : ('text' as const),
            stickerUrl: payload.stickerUrl,
            imageUrl: payload.imageUrl,
            replyTo: payload.replyTo || undefined,
            songData: payload.songData,
            gameData: payload.gameData,
            watchInvite: payload.watchInvite,
            dmGame: payload.dmGame,
            callLog: payload.callLog,
            seenByPeer: immediatelySeen,
            seenAt: immediatelySeen ? timeStr : undefined,
            deliveryStatus: 'sent' as const,
            createdAt: timeStr,
            createdAtIso: nowIso,
          },
        ],
      };
      return idx === 0
        ? [updated, ...prev.slice(1)]
        : [updated, ...prev.slice(0, idx), ...prev.slice(idx + 1)];
    });
  };

  emitCallLogRef.current = (log, partnerHandle) => {
    const partnerLower = partnerHandle.toLowerCase();
    const targetRoomId = liveUserRef.current
      ? makeDmRoomId(liveUserRef.current.username, partnerHandle)
      : undefined;
    const existing = dmThreadsRef.current.find(
      (t) =>
        t.participantId.toLowerCase() === partnerLower ||
        (targetRoomId && t.id.toLowerCase() === targetRoomId.toLowerCase())
    );
    const threadId = existing?.id || targetRoomId;
    if (!threadId) return;
    void handleSendDm(threadId, { text: '', callLog: log });
  };

  const handleRetryDmMessage = async (threadId: string, messageId: string) => {
    const saved = failedDmPayloadsRef.current[messageId];
    if (!saved) return;
    setDmThreads((prev) => retryOptimisticDmMessage(prev, threadId, messageId));
    await dispatchLiveDmSend(threadId, messageId, saved);
  };

  const handleRemoveFailedDmMessage = (threadId: string, messageId: string) => {
    delete failedDmPayloadsRef.current[messageId];
    setDmThreads((prev) => removeDmMessage(prev, threadId, messageId));
  };

  const handleOpenNotification = (item: NotificationItem) => {
    const allReadAfter = notifications.every((n) => n.read || n.id === item.id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
    );
    if (liveUser && allReadAfter) {
      void markAllNotificationsSeen(liveUser.username);
    }

    if (item.targetPinId) {
      void handleOpenPin(item.targetPinId);
      return;
    }
    if (item.type === 'watch' || item.targetPartyCode) {
      if (item.targetPartyCode) {
        watchParties.selectOrJoinParty(item.targetPartyCode);
        setActiveWatchRoomCode(item.targetPartyCode);
      }
      setActiveView('watch');
      return;
    }
    if (item.type === 'mention') {
      if (item.targetRoom && item.targetRoom.toLowerCase().startsWith('dm:')) {
        setActiveDmThreadId(item.targetRoom);
        markActiveDmRead(item.targetRoom, true);
        setActiveView('dms');
      } else {
        const targetRoom = item.targetRoom || activeLiveChannelId || channels[0]?.id || 'global';
        void handleSelectChannel(targetRoom);
        setActiveView('channels');
      }
      return;
    }
    if (item.type === 'badge') {
      setProfileInitialTab('profile');
      setActiveView('profile');
      return;
    }
    if (item.type === 'streak') {
      if (
        item.actorId &&
        item.actorId !== 'progress' &&
        item.actorId.toLowerCase() !== currentUserId.toLowerCase()
      ) {
        void handleOpenDMWithMaker(item.actorId);
        return;
      }
    }
    if (item.type === 'follow' || (item.actorId && item.actorId !== 'progress')) {
      handleOpenPublicProfile(item.actorId);
    }
  };

  const applyFreshSeedDemo = () => {
    setPins(SEED_PINS);
    setBoards(SEED_BOARDS);
    setMakers(SEED_MAKERS);
    setChannels(SEED_CHANNELS);
    setChannelMessages(SEED_CHANNEL_MESSAGES);
    setDmThreads(SEED_DM_THREADS);
    const demoStreaks = loadDmStreaks(null);
    dmStreaksRef.current = demoStreaks;
    setDmStreaks(demoStreaks);
    setWatchChat(SEED_WATCH_CHAT);
    setNotifications(SEED_NOTIFICATIONS);
    setActiveDmThreadId(SEED_DM_THREADS[0]?.id ?? '');
    setSelectedMakerId(null);
  };

  const applySavedOrSeedDemo = () => {
    const demo = loadInitialState();
    setPins(demo.pins);
    setBoards(demo.boards);
    setMakers(demo.makers);
    setChannels(demo.channels);
    setChannelMessages(demo.channelMessages);
    setDmThreads(demo.dmThreads);
    const demoStreaks = loadDmStreaks(null);
    dmStreaksRef.current = demoStreaks;
    setDmStreaks(demoStreaks);
    setWatchChat(demo.watchChat);
    setNotifications(demo.notifications);
    setActiveDmThreadId(demo.dmThreads[0]?.id ?? '');
    setSelectedMakerId(null);
  };

  const handleAuthenticated = (user: BackendUser) => {
    setSavedLiveUser(null);
    setIsDemoMode(false);
    setLiveUser(user);
    void hydrateLiveWorkspace(user);
    showToast(`Signed in as @${user.username}`);
  };

  const handleSignOut = () => {
    setAuthToken(null);
    setSavedLiveUser(null);
    setIsDemoMode(false);
    setLiveUser(null);
    void hydratePublicWorkspace();
    showToast('Signed out · Viewing live site');
  };

  const handleEnterDemo = () => {
    if (liveUser) {
      setSavedLiveUser(liveUser);
    }
    setLiveUser(null);
    setIsDemoMode(true);
    setLiveDailyPrompt(null);
    applySavedOrSeedDemo();
    showToast('Demo sandbox active · Exploring with sample makers');
  };

  const handleExitDemo = () => {
    setIsDemoMode(false);
    if (savedLiveUser) {
      const restored = savedLiveUser;
      setSavedLiveUser(null);
      setLiveUser(restored);
      void hydrateLiveWorkspace(restored);
      showToast(`Returned to live site as @${restored.username}`);
      return;
    }
    setLiveUser(null);
    void hydratePublicWorkspace();
    showToast('Returned to live site');
  };

  const handleResetDemo = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setLiveDailyPrompt(null);
    applyFreshSeedDemo();
    showToast('Demo data reset to defaults');
  };

  const activePin = activePinId ? pinsById[activePinId] ?? null : null;
  const meIsAdmin = hasAdminAccess(me, Boolean(liveUser));
  const meIsBanned = Boolean(me.banned) && !meIsAdmin;
  const meIsLocked = Boolean(me.locked) && !meIsAdmin;
  const maintenanceActive = Boolean(adminState.maintenance.enabled);
  const myEveryoneCooldownUntilMs =
    everyoneCooldowns[normalizeHandleKey(me.handle)] ?? 0;
  const activeAnnouncement =
    adminState.announcement?.enabled &&
    adminState.announcement.title.trim() &&
    !(
      adminState.announcement.dismissible &&
      dismissedAnnouncementId === adminState.announcement.id
    )
      ? adminState.announcement
      : null;

  const hintColorStyle = activeAnnouncement
    ? (() => {
        const c = normalizeHintColor(activeAnnouncement.tone);
        if (c === 'yellow') {
          return {
            bg: '#fef08a',
            border: '#eab308',
            text: '#422006',
            dot: '#ca8a04',
          };
        }
        if (c === 'red') {
          return {
            bg: '#fee2e2',
            border: '#ef4444',
            text: '#450a0a',
            dot: '#dc2626',
          };
        }
        if (c === 'green') {
          return {
            bg: '#dcfce7',
            border: '#22c55e',
            text: '#052e16',
            dot: '#16a34a',
          };
        }
        return {
          bg: '#dbeafe',
          border: '#3b82f6',
          text: '#172554',
          dot: '#2563eb',
        };
      })()
    : null;

  return (
    <div
      className={`min-h-screen w-full relative ${
        maintenanceActive ? 'pt-9' : ''
      }`}
    >
      {/* Top Maintenance Banner — overrides everything */}
      {maintenanceActive && (
        <div
          role="alert"
          className="fixed top-0 inset-x-0 z-[200] h-9 px-4 flex items-center justify-center border-b-2 border-black shadow-md"
          style={{
            backgroundColor: '#facc15',
            color: '#000000',
          }}
        >
          <span className="text-xs sm:text-sm font-black tracking-[0.08em] uppercase text-center truncate">
            CURRENTLY UNDER MAINTENANCE.
          </span>
        </div>
      )}

      <div className="min-h-screen flex w-full">
      {/* Left Navigation Sidebar */}
      <div
        className={
          meIsBanned && !isDemoMode
            ? 'opacity-55 pointer-events-none select-none cursor-not-allowed'
            : 'contents'
        }
        aria-hidden={meIsBanned && !isDemoMode ? true : undefined}
      >
      <LeftSidebar
        activeView={activeView}
        unreadNotifications={unreadNotifications}
        unreadDms={unreadDms}
        unreadChannels={unreadChannels}
        me={me}
        isLiveSession={Boolean(liveUser)}
        isDemoMode={isDemoMode}
        showEventBanner={preferences.showEvent !== false}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={(view) => setActiveView(view)}
        onOpenComposer={() => {
          if (!requireAuth('log progress')) return;
          setComposerOpen(true);
        }}
        onOpenCustomizer={() => setCustomizerOpen(true)}
        onOpenAuth={() => setAuthModalOpen(true)}
        canReturnToLive={Boolean(savedLiveUser)}
        onExitDemo={handleExitDemo}
        onOpenMoodPicker={
          preferences.showMoodStatuses !== false ? () => setMoodModalOpen(true) : undefined
        }
        onClearMood={() => {
          const updated = saveMoodStatus(me.handle, null);
          setMoodStatuses(updated);
          showToast('Mood status cleared.');
        }}
        activeCall={voiceCall.activeCall}
        callDurationSec={voiceCall.callDurationSec}
        onToggleCallMute={voiceCall.toggleMute}
        onToggleCallDeafen={voiceCall.toggleDeafen}
        onToggleCallCamera={() => {
          void voiceCall.toggleCamera();
        }}
        onToggleCallScreenShare={() => {
          void voiceCall.toggleScreenShare();
        }}
        onLeaveCall={() => {
          void voiceCall.leaveCall();
        }}
        onOpenActiveCall={handleOpenActiveCall}
      />
      </div>

      {/* Center Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Search & Quick Controls Bar */}
        <header
          className={`sticky top-0 z-30 h-14 px-3.5 sm:px-6 border-b flex items-center justify-between gap-2 sm:gap-4 backdrop-blur-md ${
            meIsBanned && !isDemoMode
              ? 'opacity-55 pointer-events-none select-none cursor-not-allowed'
              : ''
          }`}
          style={{
            backgroundColor: 'color-mix(in srgb, var(--studio-surface) 88%, transparent)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-xl border cursor-pointer shrink-0"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              <Menu size={16} />
            </button>

            <div
              className="flex items-center gap-2 flex-1 min-w-0 max-w-xl px-3 py-1.5 rounded-xl border"
              style={{
                backgroundColor: 'var(--studio-surface-muted)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <Search size={15} className="shrink-0" style={{ color: 'var(--studio-ink-muted)' }} />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeView !== 'explore') {
                    setActiveView('explore');
                  }
                }}
                placeholder="Search builds, makers..."
                aria-label="Search builds, makers, notes"
                className="w-full min-w-0 bg-transparent text-sm focus:outline-none"
              />
              <kbd
                className="hidden sm:inline text-[11px] font-mono-tabular px-1.5 py-0.5 rounded border"
                style={{
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-ink-muted)',
                }}
              >
                /
              </kbd>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Open command palette"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium studio-smooth cursor-pointer whitespace-nowrap"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              <Command size={13} />
              <span className="font-mono-tabular">Ctrl+K</span>
            </button>

            <button
              type="button"
              onClick={handleCycleTheme}
              aria-label="Cycle color theme"
              title="Cycle color theme"
              className="p-2 rounded-xl border studio-smooth cursor-pointer"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              <Palette size={15} />
            </button>

            <button
              type="button"
              onClick={() => setCustomizerOpen(true)}
              aria-label="Customize layout and theme"
              className="p-2 rounded-xl border studio-smooth cursor-pointer"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              <SlidersHorizontal size={15} />
            </button>

            <button
              type="button"
              onClick={() => {
                if (window.innerWidth >= 1280) {
                  setDesktopRailVisibility(true);
                } else {
                  setMobileOnlineOpen(true);
                }
              }}
              aria-label={`Show online members list (${onlineMakers.length} online)`}
              title="Show online list"
              className={`${
                desktopRailOpen
                  ? mobileOnlineOpen
                    ? 'hidden'
                    : 'inline-flex xl:hidden'
                  : mobileOnlineOpen
                  ? 'hidden xl:inline-flex'
                  : 'inline-flex'
              } items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-mono-tabular studio-smooth cursor-pointer`}
              style={{ borderColor: 'var(--studio-border)' }}
            >
              <Users size={14} />
              <span>{meIsBanned && !isDemoMode ? '-' : onlineMakers.length}</span>
            </button>
          </div>
        </header>

        {/* Network Offline Banner */}
        {!isBrowserOnline && !isDemoMode && (
          <div
            role="status"
            aria-live="polite"
            className="px-4 sm:px-6 py-2 border-b flex items-center justify-center gap-2 text-xs font-medium"
            style={{
              backgroundColor: 'var(--studio-surface-muted)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-ink)',
            }}
          >
            <WifiOff size={13} style={{ color: 'var(--studio-accent)' }} />
            <span>You&apos;re offline. Showing cached posts — waiting to reconnect.</span>
          </div>
        )}

        {/* Hint pop up Banner */}
        {activeAnnouncement && hintColorStyle && (
          <div
            role="region"
            aria-label="Hint pop up"
            className="px-4 sm:px-6 pt-3 flex justify-center"
          >
            <div
              className="w-full max-w-2xl px-3.5 py-2 rounded-2xl border flex items-center justify-between gap-2.5 text-xs shadow-xs"
              style={{
                backgroundColor: hintColorStyle.bg,
                borderColor: hintColorStyle.border,
                color: hintColorStyle.text,
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: hintColorStyle.dot }}
                />
                <div className="min-w-0 truncate">
                  <span className="font-semibold">{activeAnnouncement.title}</span>
                  {activeAnnouncement.body && (
                    <span className="ml-1.5 opacity-85">{activeAnnouncement.body}</span>
                  )}
                </div>
              </div>
              {activeAnnouncement.dismissible && (
                <button
                  type="button"
                  onClick={() => {
                    setDismissedAnnouncementId(activeAnnouncement.id);
                    saveDismissedAnnouncementId(activeAnnouncement.id);
                  }}
                  aria-label="Dismiss hint pop up"
                  className="p-0.5 rounded hover:opacity-70 cursor-pointer shrink-0"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Locked Account Read-Only Banner */}
        {meIsLocked && (
          <div className="px-4 sm:px-6 py-2.5 border-b bg-red-500/10 border-red-500/30 flex flex-wrap items-center justify-between gap-2 text-xs text-red-700 dark:text-red-300">
            <div className="flex items-center gap-2">
              <Lock size={13} className="shrink-0" />
              <span>
                <strong>Your account is locked</strong> (read-only mode).
                {me.moderationReason ? ` Reason: "${me.moderationReason}"` : ''}
              </span>
            </div>
            <a
              href={APPEAL_FORM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline shrink-0"
            >
              <span>Appeal</span>
              <ExternalLink size={11} />
            </a>
          </div>
        )}

        {/* Main View Canvas */}
        <main className="flex-1 p-4 sm:p-6">
          {meIsBanned && !isDemoMode ? (
            <div className="max-w-xl mx-auto py-20 px-5 text-center space-y-5">
              <div className="max-w-[260px] mx-auto">
                <img
                  src="/assets/aistudio/dead_9c73cee1.png"
                  alt="Account banned illustration"
                  className="w-full h-auto object-contain select-none"
                  draggable={false}
                />
              </div>
              <h1
                className="font-display text-3xl sm:text-[32px] font-bold tracking-tight"
                style={{ color: 'var(--studio-ink)' }}
              >
                This account has been banned
              </h1>
              <p
                className="text-[15px] leading-relaxed"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                Your account has been suspended for violating our community guidelines. If you
                believe this was a mistake, you&apos;re welcome to submit an appeal and we&apos;ll
                take a look.
              </p>
              {me.moderationReason?.trim() && (
                <p
                  className="text-xs font-mono-tabular"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  Reason: {me.moderationReason.trim()}
                </p>
              )}
              <div className="flex flex-col items-center gap-3 pt-2">
                <a
                  href={APPEAL_FORM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold studio-smooth"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-ink)',
                  }}
                >
                  <span>Submit an appeal</span>
                  <ExternalLink size={14} />
                </a>
                {liveUser && (
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="text-xs font-medium underline cursor-pointer opacity-75 hover:opacity-100"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    Sign out
                  </button>
                )}
              </div>
            </div>
          ) : (
          <>
          <ChunkErrorBoundary key={activeView}>
            <Suspense
              fallback={
                <div
                  className="max-w-4xl mx-auto py-14 text-center text-xs font-mono-tabular"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  Loading view…
                </div>
              }
            >
          {activeView === 'explore' && (
            <ExploreFeedView
              pins={pins}
              makersById={makersWithActivityById}
              makers={makersWithWatchActivity}
              currentUser={me}
              stories={stories}
              viewedStoryIds={viewedStoryIds}
              canPostStory={false}
              isDemoMode={isDemoMode}
              boards={boards}
              activeCategory={activeCategory}
              activeTopic={activeTopic}
              searchQuery={searchQuery}
              preferences={preferences}
              dailyPromptQuestion={liveDailyPrompt}
              promptAnswersCount={dailyPromptAnswers.length}
              liveWatchParties={watchParties.parties}
              watchViewerCountsByRoom={watchViewerCountsByRoom}
              activeVoiceRooms={activeVoiceRooms}
              commentersByPinId={postCommentingPresence.commentersByPinId}
              loading={liveLoading && !isDemoMode}
              loadError={liveLoadError && !isDemoMode}
              onRetryLoad={() => {
                setLiveLoadError(false);
                if (liveUser) {
                  void hydrateLiveWorkspace(liveUser);
                } else {
                  void hydratePublicWorkspace();
                }
              }}
              onSelectCategory={setActiveCategory}
              onSelectTopic={setActiveTopic}
              onChangeColumns={(cols) =>
                setPreferences((prev) => ({ ...prev, masonryColumns: cols }))
              }
              onResetSearch={() => {
                setSearchQuery('');
                setActiveCategory('all');
                setActiveTopic(null);
              }}
              onOpenPin={handleOpenPin}
              onToggleLike={handleToggleLike}
              onQuickSave={handleQuickSave}
              onOpenMaker={handleOpenPublicProfile}
              onOpenComposer={() => {
                if (!requireAuth('log progress')) return;
                setComposerPromptContext(null);
                setComposerOpen(true);
              }}
              onAnswerDailyPrompt={() => {
                if (!requireAuth('answer the daily prompt')) return;
                setComposerPromptContext(liveDailyPrompt || DAILY_PROMPT.question);
                setComposerOpen(true);
              }}
              onOpenPromptThread={() => setPromptThreadOpen(true)}
              onJoinWatchTogether={(partyCode) => {
                if (partyCode) {
                  watchParties.selectOrJoinParty(partyCode);
                  setActiveWatchRoomCode(partyCode);
                }
                setActiveView('watch');
              }}
              onJoinVoiceChannel={(channelId) => {
                if (!requireAuth('join voice channels')) return;
                setSelectedVoiceChannelId(channelId);
                setActiveView('channels');
                void voiceCall.joinVoiceChannel(channelId);
              }}
              onOpenStoryComposer={() => {
                showToast('Stories are coming soon!');
              }}
              onOpenStoryViewer={(handle) => setStoryViewerAuthor(handle)}
              onOpenOnlineList={() => {
                if (window.innerWidth >= 1280) {
                  setDesktopRailVisibility(true);
                } else {
                  setMobileOnlineOpen(true);
                }
              }}
            />
          )}

          {activeView === 'boards' &&
            (isGuestLive ? (
              <GuestSignInNotice
                icon={Bookmark}
                title="Sign in for saved boards"
                description="Sign in with your Progress account to bookmark posts and sync your boards across devices."
                onSignIn={() => setAuthModalOpen(true)}
                onExplore={() => setActiveView('explore')}
              />
            ) : (
              <BoardsView
                boards={boards}
                pinsById={pinsById}
                makersById={makersById}
                onCreateBoard={handleCreateBoard}
                onRemovePinFromBoard={handleToggleSaveToBoard}
                onOpenPin={handleOpenPin}
              />
            ))}

          {activeView === 'watch' && (
            <WatchTogetherView
              parties={watchParties.parties}
              activePartyCode={watchParties.activePartyCode}
              messages={watchParties.messages}
              participants={watchParties.participants}
              participantsByRoom={watchParties.participantsByRoom}
              onlineMakers={makersWithWatchActivity}
              currentUser={me}
              isLiveSession={Boolean(liveUser)}
              latestReaction={watchParties.latestReaction}
              latestSyncNotice={watchParties.latestSyncNotice}
              muted={watchMuted}
              volume={watchVolume}
              onMutedChange={setWatchMuted}
              onVolumeChange={setWatchVolume}
              onPopOut={() => {
                setWatchPopoutEligible(true);
                setActiveView('explore');
              }}
              onSelectParty={watchParties.selectOrJoinParty}
              onCreateParty={watchParties.createParty}
              onLeaveOrEndParty={watchParties.leaveOrEndParty}
              onDispatchEvent={watchParties.dispatchEvent}
              onSendChat={watchParties.sendChat}
              onToast={showToast}
            />
          )}

          {activeView === 'channels' &&
            (isGuestLive ? (
              <GuestSignInNotice
                icon={Hash}
                title="Sign in to join live chat"
                description="Browse real posts and maker profiles freely without an account, or sign in to read and send messages in live channels."
                onSignIn={() => setAuthModalOpen(true)}
                onExplore={() => setActiveView('explore')}
              />
            ) : (
              <ChannelsView
                channels={channels}
                messages={channelMessages}
                makersById={makersWithActivityById}
                currentUserId={currentUserId}
                isLiveSession={Boolean(liveUser)}
                typingUsers={typingByRoom[activeLiveChannelId] || []}
                watchParties={watchParties.parties}
                watchParticipantsByRoom={watchParties.participantsByRoom}
                onSelectChannel={handleSelectChannel}
                onSendMessage={handleSendChannelMessage}
                onRetryMessage={handleRetryChannelMessage}
                onRemoveFailedMessage={handleRemoveFailedChannelMessage}
                onTyping={handleSendTyping}
                onToggleReaction={handleToggleReaction}
                onOpenMaker={handleOpenPublicProfile}
                onJoinWatchParty={(partyCode) => {
                  watchParties.selectOrJoinParty(partyCode);
                  setActiveWatchRoomCode(partyCode);
                  setActiveView('watch');
                }}
                onOpenWatchTogether={() => setActiveView('watch')}
                onToast={showToast}
                currentUser={me}
                activeCall={voiceCall.activeCall}
                callParticipantsById={voiceCall.participantsByCallId}
                callLocalStream={voiceCall.localStream}
                callScreenStream={voiceCall.screenStream}
                callRemoteStreamsByHandle={voiceCall.remoteStreamsByHandle}
                callRemoteScreenStreamsByHandle={voiceCall.remoteScreenStreamsByHandle}
                callSpeakingByHandle={voiceCall.speakingByHandle}
                callDurationSec={voiceCall.callDurationSec}
                callVolume={voiceCall.callVolume}
                onChangeCallVolume={voiceCall.setCallVolume}
                selectedVoiceChannelId={selectedVoiceChannelId}
                onSelectVoiceChannel={setSelectedVoiceChannelId}
                onJoinVoiceChannel={(channelId) => {
                  if (!requireAuth('join voice channels')) return;
                  setSelectedVoiceChannelId(channelId);
                  void voiceCall.joinVoiceChannel(channelId);
                }}
                onToggleCallMute={voiceCall.toggleMute}
                onToggleCallDeafen={voiceCall.toggleDeafen}
                onToggleCallCamera={() => {
                  void voiceCall.toggleCamera();
                }}
                onToggleCallScreenShare={() => {
                  void voiceCall.toggleScreenShare();
                }}
                onExpandCall={() => voiceCall.setExpandedStageOpen(true)}
                onLeaveCall={() => {
                  void voiceCall.leaveCall();
                }}
              />
            ))}

          {activeView === 'dms' &&
            (isGuestLive ? (
              <GuestSignInNotice
                icon={MessageSquare}
                title="Sign in for direct messages"
                description="Messages are private. Sign in with your Progress account to read conversations and send DMs."
                onSignIn={() => setAuthModalOpen(true)}
                onExplore={() => setActiveView('explore')}
              />
            ) : (
              <DirectMessagesView
                threads={dmThreads}
                activeThreadId={effectiveActiveDmThreadId}
                currentUserId={currentUserId}
                currentUserHandle={me.handle}
                currentUserBackendId={liveUser?.id}
                currentUserSpotifyConnected={Boolean(me.spotifyAccount?.connected)}
                currentUser={me}
                isLiveSession={Boolean(liveUser)}
                typingUsers={typingByRoom[effectiveActiveDmThreadId] || []}
                makersById={makersWithActivityById}
                dmStreaks={dmStreaks}
                watchParties={watchParties.parties}
                watchParticipantsByRoom={watchParties.participantsByRoom}
                onSelectThread={handleSelectDmThread}
                onStartThreadWithMaker={handleOpenDMWithMaker}
                onSendMessage={handleSendDm}
                onRetryMessage={handleRetryDmMessage}
                onRemoveFailedMessage={handleRemoveFailedDmMessage}
                onToggleReaction={handleToggleDmReaction}
                onTyping={handleSendTyping}
                onOpenMaker={handleOpenPublicProfile}
                onPeerLastActive={handlePeerLastActive}
                onJoinWatchParty={(partyCode) => {
                  watchParties.selectOrJoinParty(partyCode);
                  setActiveWatchRoomCode(partyCode);
                  setActiveView('watch');
                }}
                onOpenWatchTogether={() => setActiveView('watch')}
                onOpenMoodPicker={
                  preferences.showMoodStatuses !== false ? () => setMoodModalOpen(true) : undefined
                }
                onToast={showToast}
                activeCall={voiceCall.activeCall}
                callParticipants={activeCallParticipants}
                callLocalStream={voiceCall.localStream}
                callScreenStream={voiceCall.screenStream}
                callRemoteStreamsByHandle={voiceCall.remoteStreamsByHandle}
                callRemoteScreenStreamsByHandle={voiceCall.remoteScreenStreamsByHandle}
                callSpeakingByHandle={voiceCall.speakingByHandle}
                callDurationSec={voiceCall.callDurationSec}
                callVolume={voiceCall.callVolume}
                onChangeCallVolume={voiceCall.setCallVolume}
                onStartCall={(partner, options) => {
                  if (!requireAuth('start a call')) return;
                  void voiceCall.startDmCall(partner, options);
                }}
                onToggleCallMute={voiceCall.toggleMute}
                onToggleCallDeafen={voiceCall.toggleDeafen}
                onToggleCallCamera={() => {
                  void voiceCall.toggleCamera();
                }}
                onToggleCallScreenShare={() => {
                  void voiceCall.toggleScreenShare();
                }}
                onExpandCall={() => voiceCall.setExpandedStageOpen(true)}
                onLeaveCall={() => {
                  void voiceCall.leaveCall();
                }}
              />
            ))}

          {activeView === 'notifications' &&
            (isGuestLive ? (
              <GuestSignInNotice
                icon={Bell}
                title="Sign in for notifications"
                description="Sign in with your Progress account to see likes, comments, mentions, and follows."
                onSignIn={() => setAuthModalOpen(true)}
                onExplore={() => setActiveView('explore')}
              />
            ) : (
              <NotificationsView
                notifications={notifications}
                makersById={makersById}
                onMarkAllRead={async () => {
                  setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                  if (liveUser) {
                    await markAllNotificationsSeen(liveUser.username);
                  }
                }}
                onOpenNotification={handleOpenNotification}
              />
            ))}

          {activeView === 'profile' && (
            <ProfileView
              me={me}
              myPins={pins.filter((p) => p.authorId === me.id)}
              allPins={pins}
              makersById={makersById}
              boards={boards}
              preferences={preferences}
              isLiveSession={Boolean(liveUser)}
              isDemoMode={isDemoMode}
              initialTab={profileInitialTab}
              initialSettingsTab={profileInitialSettingsTab}
              dailyPrompt={liveDailyPrompt}
              onOpenPin={handleOpenPin}
              onDeletePin={handleDeletePin}
              onOpenComposer={() => {
                if (!requireAuth('log progress')) return;
                setComposerOpen(true);
              }}
              onOpenPublicProfile={handleOpenPublicProfile}
              onSelectAvatarSticker={handleUpdateMyAvatarSticker}
              onSelectAvatarPhoto={handleUpdateMyAvatarPhoto}
              onSelectDisplayBadge={handleUpdateDisplayBadge}
              onOpenAuth={() => setAuthModalOpen(true)}
              onSignOut={handleSignOut}
              onUpdateProfile={handleUpdateProfile}
              onUpdatePreferences={handleUpdatePreferences}
              onSelectTheme={handleSelectTheme}
              onDeleteAccount={handleDeleteAccount}
              onUpdateMemberRole={handleUpdateMemberRole}
              onToggleMemberBadge={handleToggleMemberBadge}
              onUpdateDailyPrompt={handleUpdateDailyPrompt}
              canReturnToLive={Boolean(savedLiveUser)}
              onEnterDemo={handleEnterDemo}
              onExitDemo={handleExitDemo}
              onResetDemo={handleResetDemo}
              onOpenExplore={() => setActiveView('explore')}
              onOpenAdminPage={() => setActiveView('admin')}
            />
          )}

          {activeView === 'admin' && (
            <AdminPageView
              me={me}
              makers={Object.values(makersById)}
              pins={pins}
              preferences={preferences}
              dailyPrompt={liveDailyPrompt}
              maintenance={adminState.maintenance}
              announcement={adminState.announcement}
              reports={reports}
              reportsLoading={reportsLoading}
              sentNotifications={sentAdminNotifs}
              everyoneCooldownUntilMs={myEveryoneCooldownUntilMs}
              isLiveSession={Boolean(liveUser)}
              isDemoMode={isDemoMode}
              canReturnToLive={Boolean(savedLiveUser)}
              onBackToSettings={() => {
                setProfileInitialTab('settings');
                setProfileInitialSettingsTab('profile');
                setActiveView('profile');
              }}
              onOpenPin={handleOpenPin}
              onDeletePin={handleDeletePin}
              onOpenPublicProfile={handleOpenPublicProfile}
              onUpdateMemberRole={handleUpdateMemberRole}
              onToggleMemberBadge={handleToggleMemberBadge}
              onToggleMemberLock={handleToggleMemberLock}
              onToggleMemberBan={handleToggleMemberBan}
              onUpdateDailyPrompt={handleUpdateDailyPrompt}
              onUpdatePreferences={handleUpdatePreferences}
              onUpdateMaintenance={handleUpdateMaintenance}
              onUpdateAnnouncement={handleUpdateAnnouncement}
              onSendNotification={handleSendAdminNotification}
              onUpdateReportStatus={handleUpdateReportStatus}
              onRefreshReports={() => {
                void syncBackendReports();
              }}
              onEnterDemo={handleEnterDemo}
              onExitDemo={handleExitDemo}
              onResetDemo={handleResetDemo}
              onOpenExplore={() => setActiveView('explore')}
            />
          )}

          {activeView === 'public-profile' && publicProfileHandle && (
            <PublicProfileView
              targetHandle={publicProfileHandle}
              makersById={makersWithActivityById}
              allPins={pins}
              currentUser={me}
              isLiveSession={Boolean(liveUser)}
              onBack={() =>
                setActiveView(
                  previousView === 'public-profile' ? 'explore' : previousView
                )
              }
              onEditOwnProfile={() => setActiveView('profile')}
              onOpenPin={handleOpenPin}
              onToggleFollow={handleToggleFollow}
              onStartDM={handleOpenDMWithMaker}
              onOpenPublicProfile={handleOpenPublicProfile}
              onReportUser={(maker) => {
                if (!requireAuth('report a member')) return;
                setReportTarget({
                  targetType: 'user',
                  targetId: maker.id,
                  targetLabel: `${maker.name} (@${maker.handle})`,
                  targetHandle: maker.handle,
                });
              }}
            />
          )}
            </Suspense>
          </ChunkErrorBoundary>
          </>
          )}
        </main>
      </div>

      {/* Compact Right Rail: Current Online People */}
      <RightOnlineRail
        makers={makersWithWatchActivity}
        currentUserId={currentUserId}
        currentUser={me}
        selectedMakerId={selectedMakerId}
        mobileOpen={mobileOnlineOpen}
        desktopOpen={desktopRailOpen}
        disabled={meIsBanned && !isDemoMode}
        onCloseMobile={() => setMobileOnlineOpen(false)}
        onCloseDesktop={() => setDesktopRailVisibility(false)}
        onSelectMaker={setSelectedMakerId}
        onToggleFollow={handleToggleFollow}
        onStartDM={handleOpenDMWithMaker}
        onOpenProfile={handleOpenPublicProfile}
        onJoinWatchParty={(partyCode) => {
          watchParties.selectOrJoinParty(partyCode);
          setActiveView('watch');
          setSelectedMakerId(null);
        }}
      />

      {/* Modals & Drawers */}
      <ChunkErrorBoundary fallbackTitle="Dialog failed to load">
        <Suspense fallback={null}>
      {activePin && (
        <PinDetailModal
          pin={activePin}
          author={makersById[activePin.authorId]}
          makersById={makersWithActivityById}
          currentUserId={currentUserId}
          boards={boards}
          onClose={() => setActivePinId(null)}
          onToggleLike={handleToggleLike}
          onToggleSaveToBoard={handleToggleSaveToBoard}
          onAddComment={handleAddComment}
          onToggleFollow={handleToggleFollow}
          onOpenDM={handleOpenDMWithMaker}
          onOpenMaker={handleOpenPublicProfile}
          onDeletePin={handleDeletePin}
          onSelectTopic={(tag) => {
            setActiveTopic(tag);
            setActivePinId(null);
            setActiveView('explore');
          }}
          onCommentingChange={postCommentingPresence.reportCommentingActivity}
          onReportPin={(pin) => {
            if (!requireAuth('report a post')) return;
            const author = makersById[pin.authorId];
            setReportTarget({
              targetType: 'pin',
              targetId: pin.id,
              targetLabel: pin.title || 'Untitled entry',
              targetHandle: author?.handle ?? pin.authorId,
            });
          }}
        />
      )}

      <DailyPromptThreadModal
        open={promptThreadOpen}
        question={liveDailyPrompt || DAILY_PROMPT.question}
        dateLabel={isDemoMode ? DAILY_PROMPT.dateLabel : 'Daily Studio Prompt'}
        answers={dailyPromptAnswers}
        makersById={makersWithActivityById}
        onClose={() => setPromptThreadOpen(false)}
        onAddAnswer={() => {
          if (!requireAuth('answer the daily prompt')) return;
          setComposerPromptContext(liveDailyPrompt || DAILY_PROMPT.question);
          setComposerOpen(true);
        }}
        onOpenPin={handleOpenPin}
        onToggleLike={handleToggleLike}
        onOpenMaker={handleOpenPublicProfile}
        onSelectTopic={(tag) => {
          setActiveTopic(tag);
          setActiveView('explore');
        }}
      />

      <ComposePinModal
        open={composerOpen}
        makers={makersWithWatchActivity}
        promptQuestion={composerPromptContext}
        onClose={() => {
          setComposerOpen(false);
          setComposerPromptContext(null);
        }}
        onCreatePin={handleCreatePin}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      <CustomizerDrawer
        open={customizerOpen}
        preferences={preferences}
        onClose={() => setCustomizerOpen(false)}
        onUpdate={handleUpdatePreferences}
        onSelectTheme={handleSelectTheme}
        onReset={() => handleUpdatePreferences(DEFAULT_PREFERENCES)}
      />

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onNavigate={(view) => setActiveView(view)}
        onSelectTheme={handleSelectTheme}
        onOpenComposer={() => {
          if (!requireAuth('log progress')) return;
          setComposerOpen(true);
        }}
      />

      <MoodStatusModal
        open={moodModalOpen}
        currentMood={me.customMood}
        maker={me}
        onSave={(mood) => {
          const updated = saveMoodStatus(me.handle, mood);
          setMoodStatuses(updated);
          showToast(mood ? 'Mood status updated.' : 'Mood status cleared.');
        }}
        onClose={() => setMoodModalOpen(false)}
      />

      <StoryComposerModal
        open={storyComposerOpen}
        onClose={() => setStoryComposerOpen(false)}
        onPublish={handlePublishStory}
      />

      <StoryViewerModal
        open={Boolean(storyViewerAuthor)}
        initialAuthorHandle={storyViewerAuthor}
        authorHandlesOrder={storyViewerAuthorsOrder}
        storiesByHandle={storiesByHandle}
        makersByHandle={makersWithActivityByHandle}
        currentUser={me}
        onClose={() => setStoryViewerAuthor(null)}
        onMarkViewed={handleMarkStoryViewed}
        onDeleteStory={handleDeleteStory}
        onReplyToStory={handleReplyToStory}
        onOpenProfile={handleOpenPublicProfile}
        onOpenComposer={() => {
          setStoryViewerAuthor(null);
          showToast('Stories are coming soon!');
        }}
      />

      {/* Discord-style Voice/Video Call Overlay (audio tracks, incoming ring, PiP, fullscreen stage) */}
      <CallOverlay
        activeCall={voiceCall.activeCall}
        incomingCall={voiceCall.incomingCall}
        participants={activeCallParticipants}
        currentUser={me}
        makersById={makersWithActivityById}
        localStream={voiceCall.localStream}
        screenStream={voiceCall.screenStream}
        remoteStreamsByHandle={voiceCall.remoteStreamsByHandle}
        remoteScreenStreamsByHandle={voiceCall.remoteScreenStreamsByHandle}
        speakingByHandle={voiceCall.speakingByHandle}
        callDurationSec={voiceCall.callDurationSec}
        callVolume={voiceCall.callVolume}
        onChangeCallVolume={voiceCall.setCallVolume}
        expandedStageOpen={voiceCall.expandedStageOpen}
        isViewingCallInline={isViewingCallInline}
        rightRailOpen={desktopRailOpen}
        onAcceptIncoming={(withVideo) => {
          void voiceCall.acceptIncomingCall(withVideo);
        }}
        onDeclineIncoming={voiceCall.declineIncomingCall}
        onToggleMute={voiceCall.toggleMute}
        onToggleDeafen={voiceCall.toggleDeafen}
        onToggleCamera={() => {
          void voiceCall.toggleCamera();
        }}
        onToggleScreenShare={() => {
          void voiceCall.toggleScreenShare();
        }}
        onSetExpanded={voiceCall.setExpandedStageOpen}
        onLeave={() => {
          void voiceCall.leaveCall();
        }}
        onReturnToCallView={handleOpenActiveCall}
      />

      {/* Floating Pop-out Stream Mini-Player */}
      {showWatchPopout && activeWatchParty && (
        <WatchMiniPlayer
          party={activeWatchParty}
          currentUser={me}
          rightRailOpen={desktopRailOpen}
          muted={watchMuted}
          volume={watchVolume}
          onToggleMute={() => setWatchMuted((m) => !m)}
          onDispatchEvent={watchParties.dispatchEvent}
          onExpand={() => setActiveView('watch')}
          onClose={handleCloseWatchPopout}
        />
      )}

      {/* Sleek Floating Spotify Listen Together Pop-out */}
      {showListenPopout && activeListenSession && liveUser && (
        <SpotifyListenMiniPlayer
          session={activeListenSession}
          currentUsername={liveUser.username}
          rightRailOpen={desktopRailOpen}
          stackedAboveVideo={showWatchPopout}
          syncing={listenMiniSyncing}
          onSync={handleSyncListenPopout}
          onClose={handleDismissListenPopout}
        />
      )}

      {/* User / Post Report Modal */}
      <ReportModal
        open={Boolean(reportTarget)}
        targetType={reportTarget?.targetType ?? 'pin'}
        targetId={reportTarget?.targetId ?? ''}
        targetLabel={reportTarget?.targetLabel ?? ''}
        targetHandle={reportTarget?.targetHandle}
        onClose={() => setReportTarget(null)}
        onSubmit={handleSubmitReport}
      />
        </Suspense>
      </ChunkErrorBoundary>

      {/* Top-Center Rich Notification Banner (Admin Notify & Badge Awards) */}
      {toastBanner && (() => {
        const showActorAvatar =
          toastBanner.kind !== 'badge' && !toastBanner.isSystem && Boolean(toastBanner.actorHandle);
        const actorMaker = showActorAvatar
          ? Object.values(makersById).find(
              (m) => m.handle.toLowerCase() === toastBanner.actorHandle!.toLowerCase()
            )
          : undefined;
        return (
          <div
            role="status"
            aria-live="polite"
            className={`fixed left-1/2 -translate-x-1/2 z-[150] w-full max-w-sm px-4 py-3 rounded-2xl border shadow-2xl flex items-start gap-3 animate-modal-enter ${
              maintenanceActive ? 'top-12' : 'top-4'
            }`}
            style={{
              backgroundColor: 'var(--studio-surface)',
              color: 'var(--studio-ink)',
              borderColor:
                toastBanner.kind === 'badge'
                  ? 'rgba(245, 158, 11, 0.5)'
                  : 'var(--studio-accent)',
            }}
          >
            {showActorAvatar ? (
              <div className="shrink-0 mt-0.5">
                <MakerAvatar maker={actorMaker} size="md" />
              </div>
            ) : toastBanner.kind === 'badge' ? (
              <Award size={16} className="text-amber-500 shrink-0 mt-0.5" />
            ) : null}
            <div className="min-w-0 flex-1 text-left">
              <div className="text-xs font-bold leading-snug">{toastBanner.header}</div>
              {toastBanner.body && (
                <div
                  className="text-[11px] leading-relaxed mt-0.5 whitespace-pre-wrap"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  {toastBanner.body}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setToastBanner(null)}
              aria-label="Dismiss notification"
              className="p-1 rounded-lg hover:opacity-70 cursor-pointer shrink-0"
            >
              <X size={13} />
            </button>
          </div>
        );
      })()}

      {/* Top-Center Action Feedback Toast */}
      {toastText && !toastBanner && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 -translate-x-1/2 z-[140] px-4 py-2.5 rounded-xl border text-xs font-semibold shadow-xl max-w-[90vw] text-center animate-modal-enter ${
            maintenanceActive ? 'top-12' : 'top-4'
          }`}
          style={{
            backgroundColor: 'var(--studio-ink)',
            color: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
          }}
        >
          {toastText}
        </div>
      )}
      </div>
    </div>
  );
}
