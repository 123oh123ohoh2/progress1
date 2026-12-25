import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  AlertCircle,
  Check,
  CheckCheck,
  Flame,
  Gamepad2,
  Heart,
  ImagePlus,
  Loader2,
  Music,
  Phone,
  Radio,
  RotateCcw,
  Search,
  Send,
  SmilePlus,
  SquarePen,
  Tv,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  createListenSession,
  endListenSession,
  fetchListenSessions,
  fetchRobloxPresence,
  fetchSpotifyNowPlaying,
  fetchSteamNowPlaying,
  fetchUserByIdOrUsername,
  joinListenSession,
  leaveListenSession,
  syncMeToListenSession,
  uploadImageDataUrl,
  type ListenSession,
  type RobloxPresenceResponse,
  type SpotifyNowPlayingTrack,
  type SteamNowPlayingResponse,
} from '../services/progressApi';
import { useChatAutoScroll } from '../hooks/useChatAutoScroll';
import {
  extractBackendLastActive,
  formatClockTime,
  formatCompactRelativeTime,
  formatInstagramLastActive,
  getActiveMentionQuery,
  normalizeRobloxPresence,
  pickNewestTimestamp,
} from '../utils/backendAdapter';
import { getRelationshipStatus } from '../utils/studioLogic';
import {
  createInitialDmGame,
  getDmGamePreviewText,
  getPlayerSlot,
  pickDemoBotMove,
} from '../utils/dmGames';
import {
  evaluateDmStreak,
  type DmStreakMap,
} from '../utils/dmStreaks';
import { playListenTogetherSound } from '../utils/soundEffects';
import type {
  ActiveCallState,
  CallParticipant,
  ChatReplyRef,
  ChatSendPayload,
  ChatSongData,
  DirectThread,
  DmTurnGameKind,
  DmTurnGameState,
  MakerProfile,
  WatchInviteData,
  WatchParty,
} from '../types/studio';
import { getCallLogPreviewText } from '../utils/callProtocol';
import { CallStageView } from './CallStageView';
import { ChatGamePickerPopover } from './ChatGamesModal';
import { DmCallLogCard } from './DmCallLogCard';
import { DmTurnGameCard } from './DmTurnGameCard';
import { notifyListenSessionChanged } from './SpotifyListenMiniPlayer';
import {
  ChatGameCard,
  ChatImageAttachment,
  ChatImageLightbox,
  ChatReplyComposerBar,
  ChatReplyQuote,
  ChatRichMessageText,
  ChatSongCard,
  ChatWatchInviteCard,
  InstagramTypingBubble,
  MentionAutocompletePopover,
  SpotifySongSearchPopover,
  WatchPartyInvitePopover,
  resizeChatImageToDataUrl,
} from './ChatMessageMedia';
import { MakerAvatar } from './MakerAvatar';
import { MessageReactionsRow } from './MessageReactionsBar';
import { DmListenBanner } from './SpotifyNowPlayingCard';
import { StickerPicker } from './StickerPicker';

interface DirectMessagesViewProps {
  threads: DirectThread[];
  activeThreadId: string;
  currentUserId?: string;
  currentUserHandle?: string;
  currentUserBackendId?: string;
  currentUserSpotifyConnected?: boolean;
  currentUser?: MakerProfile;
  isLiveSession?: boolean;
  typingUsers?: string[];
  makersById: Record<string, MakerProfile>;
  dmStreaks?: DmStreakMap;
  watchParties?: WatchParty[];
  watchParticipantsByRoom?: Record<string, { handle: string }[]>;
  onSelectThread: (threadId: string) => void;
  onStartThreadWithMaker?: (makerId: string) => void;
  onSendMessage: (threadId: string, payload: ChatSendPayload) => void;
  onRetryMessage?: (threadId: string, messageId: string) => void;
  onRemoveFailedMessage?: (threadId: string, messageId: string) => void;
  onToggleReaction?: (threadId: string, messageId: string, emoji: string) => void;
  onTyping?: (threadId: string, isTyping?: boolean) => void;
  onOpenMaker: (makerId: string) => void;
  onPeerLastActive?: (makerId: string, lastActive: string, backendId?: string) => void;
  onJoinWatchParty?: (partyCode: string) => void;
  onOpenWatchTogether?: () => void;
  onOpenMoodPicker?: () => void;
  onToast?: (msg: string) => void;
  activeCall?: ActiveCallState | null;
  callParticipants?: CallParticipant[];
  callLocalStream?: MediaStream | null;
  callScreenStream?: MediaStream | null;
  callRemoteStreamsByHandle?: Record<string, MediaStream>;
  callRemoteScreenStreamsByHandle?: Record<string, MediaStream>;
  callSpeakingByHandle?: Record<string, boolean>;
  callDurationSec?: number;
  callVolume?: number;
  onChangeCallVolume?: (volume: number) => void;
  onStartCall?: (partner: MakerProfile, options?: { video?: boolean; dmThreadId?: string }) => void;
  onToggleCallMute?: () => void;
  onToggleCallDeafen?: () => void;
  onToggleCallCamera?: () => void;
  onToggleCallScreenShare?: () => void;
  onExpandCall?: () => void;
  onLeaveCall?: () => void;
}

const GAME_CACHE_TTL = 30_000;

function getStreakTier(days: number): { color: string; label: string } {
  if (days >= 30) return { color: '#a855f7', label: 'inferno' };
  if (days >= 14) return { color: '#ec4899', label: 'electric' };
  if (days >= 7) return { color: '#ef4444', label: 'blazing' };
  if (days >= 3) return { color: '#f97316', label: 'hot' };
  return { color: '#f59e0b', label: 'spark' };
}

function DmStreakBadge({
  days,
  status,
  partnerName,
  meSentToday = false,
  peerSentToday = false,
}: {
  days: number;
  status: 'active' | 'pending_today' | 'expired';
  partnerName: string;
  meSentToday?: boolean;
  peerSentToday?: boolean;
}) {
  if (days <= 0) return null;
  const isPending = status === 'pending_today';
  const tier = getStreakTier(days);
  const title = isPending
    ? meSentToday && !peerSentToday
      ? `${days}-day streak with ${partnerName} — waiting for ${partnerName} to reply today`
      : !meSentToday && peerSentToday
      ? `${days}-day streak with ${partnerName} — ${partnerName} messaged today, reply to keep it alive!`
      : `${days}-day message streak with ${partnerName} — both message today to keep it alive!`
    : `${days}-day ${tier.label} message streak with ${partnerName}`;
  const color = isPending ? '#f59e0b' : tier.color;

  return (
    <span
      data-testid="dm-streak-badge"
      data-streak-status={status}
      title={title}
      aria-label={title}
      className="inline-flex items-center gap-[2px] text-[11px] font-bold font-mono-tabular shrink-0 leading-none select-none"
      style={{ color }}
    >
      <Flame
        size={12}
        strokeWidth={isPending ? 2.2 : 1.9}
        fill={isPending ? 'none' : 'currentColor'}
        className="shrink-0"
      />
      <span className="leading-none">{days}</span>
    </span>
  );
}

export function DirectMessagesView({
  threads,
  activeThreadId,
  currentUserId = 'me',
  currentUserHandle,
  currentUserBackendId,
  currentUserSpotifyConnected = false,
  currentUser,
  isLiveSession = false,
  typingUsers = [],
  makersById,
  dmStreaks = {},
  watchParties = [],
  watchParticipantsByRoom = {},
  onSelectThread,
  onStartThreadWithMaker,
  onSendMessage,
  onRetryMessage,
  onRemoveFailedMessage,
  onToggleReaction,
  onTyping,
  onOpenMaker,
  onPeerLastActive,
  onJoinWatchParty,
  onOpenWatchTogether,
  onOpenMoodPicker,
  onToast,
  activeCall = null,
  callParticipants = [],
  callLocalStream = null,
  callScreenStream = null,
  callRemoteStreamsByHandle = {},
  callRemoteScreenStreamsByHandle = {},
  callSpeakingByHandle = {},
  callDurationSec = 0,
  callVolume = 1,
  onChangeCallVolume,
  onStartCall,
  onToggleCallMute,
  onToggleCallDeafen,
  onToggleCallCamera,
  onToggleCallScreenShare,
  onExpandCall,
  onLeaveCall,
}: DirectMessagesViewProps) {
  const [threadSearch, setThreadSearch] = useState('');
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [selectedSticker, setSelectedSticker] = useState<string | undefined>(undefined);
  const [stagedImageUrl, setStagedImageUrl] = useState<string | undefined>(undefined);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatReplyRef | null>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [songSearchOpen, setSongSearchOpen] = useState(false);
  const [songInitialQuery, setSongInitialQuery] = useState('');
  const [gamePickerOpen, setGamePickerOpen] = useState(false);
  const [watchInviteOpen, setWatchInviteOpen] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [activeElevatorGameId, setActiveElevatorGameId] = useState<string | null>(null);
  const [heartBurst, setHeartBurst] = useState<{ msgId: string; nonce: number } | null>(null);
  const heartBurstTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ msgId: string; ts: number } | null>(null);

  useEffect(() => {
    return () => {
      if (heartBurstTimerRef.current) {
        window.clearTimeout(heartBurstTimerRef.current);
      }
    };
  }, []);

  const triggerHeartReaction = (msgId: string) => {
    if (!activeThread || !onToggleReaction) return;
    onToggleReaction(activeThread.id, msgId, '❤️');
    setHeartBurst((prev) => ({ msgId, nonce: (prev?.nonce ?? 0) + 1 }));
    if (heartBurstTimerRef.current) {
      window.clearTimeout(heartBurstTimerRef.current);
    }
    heartBurstTimerRef.current = window.setTimeout(() => {
      setHeartBurst(null);
      heartBurstTimerRef.current = null;
    }, 700);
  };

  const [partnerTrack, setPartnerTrack] = useState<SpotifyNowPlayingTrack | null>(null);
  const [partnerSession, setPartnerSession] = useState<ListenSession | null>(null);
  const [myHostSession, setMyHostSession] = useState<ListenSession | null>(null);
  const [robloxPresence, setRobloxPresence] = useState<RobloxPresenceResponse | null>(null);
  const [steamNP, setSteamNP] = useState<SteamNowPlayingResponse | null>(null);
  const [partnerLastActive, setPartnerLastActive] = useState<string | undefined>(undefined);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [listenBusy, setListenBusy] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);

  const gameCacheRef = useRef<
    Record<
      string,
      {
        steam: SteamNowPlayingResponse | null;
        roblox: RobloxPresenceResponse | null;
        fetchedAt: number;
      }
    >
  >({});

  const makersByLowerKey = useMemo(() => {
    const map = new Map<string, MakerProfile>();
    Object.values(makersById).forEach((m) => {
      map.set(m.id.toLowerCase(), m);
      map.set(m.handle.toLowerCase(), m);
    });
    return map;
  }, [makersById]);

  const resolveParticipantMaker = (participantId: string): MakerProfile => {
    const direct =
      makersById[participantId] ||
      makersByLowerKey.get(participantId.toLowerCase());
    if (direct) return direct;
    const handle = participantId.replace(/^@/, '') || 'maker';
    return {
      id: participantId,
      name: handle,
      handle,
      role: 'Studio Maker',
      bio: '',
      avatarColor: '#2563EB',
      avatarInitials: handle.slice(0, 2).toUpperCase() || 'MK',
      online: false,
      presenceState: 'offline',
      statusText: 'offline',
      streakDays: 0,
      timezone: 'UTC',
      following: false,
    };
  };

  const activeThread =
    threads.find((t) => t.id.toLowerCase() === activeThreadId.toLowerCase()) ??
    threads[0];
  const partner = activeThread
    ? resolveParticipantMaker(activeThread.participantId)
    : undefined;
  const partnerHandle = partner?.handle || activeThread?.participantId || '';
  const meMaker =
    makersById[currentUserId] || makersByLowerKey.get(currentUserId.toLowerCase());
  const meDisplayHandle = currentUserHandle || meMaker?.handle || 'you';

  const activeMention = useMemo(() => getActiveMentionQuery(draft), [draft]);
  const mentionCandidates = useMemo(() => {
    if (!activeMention) return [];
    const q = activeMention.query.toLowerCase();
    return Object.values(makersById)
      .filter(
        (m) =>
          m.handle.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [activeMention, makersById]);

  useEffect(() => {
    setMentionIndex(0);
  }, [activeMention?.query]);

  const filteredThreads = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter((thread) => {
      const person = resolveParticipantMaker(thread.participantId);
      const lastMsg = thread.messages[thread.messages.length - 1];
      return (
        person.name.toLowerCase().includes(q) ||
        person.handle.toLowerCase().includes(q) ||
        (lastMsg?.text || '').toLowerCase().includes(q)
      );
    });
  }, [threads, threadSearch, makersById, makersByLowerKey]);

  const streakByThreadId = useMemo(() => {
    const out: Record<string, ReturnType<typeof evaluateDmStreak>> = {};
    for (const thread of threads) {
      const person =
        makersById[thread.participantId] ||
        makersByLowerKey.get(thread.participantId.toLowerCase());
      const handleKey = (person?.handle || thread.participantId).toLowerCase();
      const idKey = thread.participantId.toLowerCase();
      out[thread.id] = evaluateDmStreak(dmStreaks[handleKey] || dmStreaks[idKey]);
    }
    return out;
  }, [threads, dmStreaks, makersById, makersByLowerKey]);

  const otherMakersForNewChat = useMemo(() => {
    const meIdLower = currentUserId.toLowerCase();
    const meHandleLowerVal = meDisplayHandle.toLowerCase();
    return Object.values(makersById).filter(
      (m) =>
        m.id.toLowerCase() !== meIdLower &&
        m.handle.toLowerCase() !== meHandleLowerVal
    );
  }, [makersById, currentUserId, meDisplayHandle]);

  useEffect(() => {
    setReplyTo(null);
  }, [activeThread?.id]);

  useEffect(() => {
    setPartnerTrack(null);
    setPartnerSession(null);
    setRobloxPresence(null);
    setSteamNP(null);
    setPartnerLastActive(undefined);

    if (!isLiveSession || !partnerHandle) return;
    let cancelled = false;
    let resolvedPeerId = partner?.backendId || '';
    let lastUserFetchAt = 0;
    const USER_LAST_ACTIVE_TTL = 30_000;

    const pollPresence = async () => {
      const shouldFetchUser =
        !resolvedPeerId || Date.now() - lastUserFetchAt >= USER_LAST_ACTIVE_TTL;
      const [sessions, lookedUpUser] = await Promise.all([
        fetchListenSessions().catch(() => []),
        shouldFetchUser
          ? fetchUserByIdOrUsername(partnerHandle, resolvedPeerId || undefined).catch(
              () => null
            )
          : Promise.resolve(null),
      ]);
      if (cancelled) return;

      if (shouldFetchUser) {
        lastUserFetchAt = Date.now();
      }
      if (lookedUpUser) {
        if (!resolvedPeerId && lookedUpUser.id) {
          resolvedPeerId = lookedUpUser.id;
        }
        const freshLastActive = extractBackendLastActive(lookedUpUser);
        if (freshLastActive) {
          setPartnerLastActive((prev) => pickNewestTimestamp(prev, freshLastActive));
          onPeerLastActive?.(partnerHandle, freshLastActive, lookedUpUser.id);
        } else if (lookedUpUser.id && !partner?.backendId) {
          onPeerLastActive?.(partnerHandle, partner?.lastActive || '', lookedUpUser.id);
        }
      }

      const foundPartnerSession =
        sessions.find(
          (s) => s.hostUsername.toLowerCase() === partnerHandle.toLowerCase()
        ) ?? null;
      const foundMySession =
        sessions.find(
          (s) => s.hostUsername.toLowerCase() === currentUserId.toLowerCase()
        ) ?? null;
      setPartnerSession(foundPartnerSession);
      setMyHostSession(foundMySession);

      if (resolvedPeerId) {
        const sp = await fetchSpotifyNowPlaying(resolvedPeerId).catch(() => null);
        if (cancelled) return;
        setPartnerTrack(sp?.playing ?? null);

        const cached = gameCacheRef.current[resolvedPeerId];
        if (cached && Date.now() - cached.fetchedAt < GAME_CACHE_TTL) {
          setRobloxPresence(cached.roblox);
          setSteamNP(cached.steam);
        } else {
          const [rb, st] = await Promise.all([
            fetchRobloxPresence(resolvedPeerId).catch(() => null),
            fetchSteamNowPlaying(resolvedPeerId).catch(() => null),
          ]);
          if (cancelled) return;
          const normRb = normalizeRobloxPresence(rb);
          const validRoblox =
            normRb && (normRb.state === 'in_game' || normRb.state === 'in_studio')
              ? rb
              : null;
          const validSteam = st?.playing?.gameName ? st : null;
          gameCacheRef.current[resolvedPeerId] = {
            roblox: validRoblox,
            steam: validSteam,
            fetchedAt: Date.now(),
          };
          setRobloxPresence(validRoblox);
          setSteamNP(validSteam);
        }
      }
    };

    pollPresence();
    const timer = window.setInterval(pollPresence, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isLiveSession, partnerHandle, partner?.backendId, currentUserId, onPeerLastActive]);

  const handleJoinAndSync = async (sessionId: string) => {
    if (!currentUserBackendId) return;
    setListenBusy(true);
    await joinListenSession(sessionId, currentUserBackendId);
    const sync = await syncMeToListenSession(sessionId, currentUserBackendId);
    setListenBusy(false);
    onToast?.(sync.synced ? 'Joined and synced!' : sync.reason || "Couldn't sync.");
    const sessions = await fetchListenSessions().catch(() => []);
    setPartnerSession(
      sessions.find((s) => s.id === sessionId) ?? partnerSession
    );
    notifyListenSessionChanged();
  };

  const handleSync = async (sessionId: string) => {
    if (!currentUserBackendId) return;
    setListenBusy(true);
    const sync = await syncMeToListenSession(sessionId, currentUserBackendId);
    setListenBusy(false);
    onToast?.(sync.synced ? 'Synced!' : sync.reason || "Couldn't sync.");
    notifyListenSessionChanged();
  };

  const handleLeave = async (sessionId: string) => {
    if (!currentUserBackendId) return;
    setListenBusy(true);
    await leaveListenSession(sessionId, currentUserBackendId);
    setListenBusy(false);
    const sessions = await fetchListenSessions().catch(() => []);
    setPartnerSession(sessions.find((s) => s.id === sessionId) ?? null);
    notifyListenSessionChanged();
  };

  const handleEndSession = async (sessionId: string) => {
    if (!currentUserBackendId) return;
    setListenBusy(true);
    await endListenSession(sessionId, currentUserBackendId);
    setListenBusy(false);
    setMyHostSession(null);
    setPartnerSession(null);
    onToast?.('Ended listening session.');
    notifyListenSessionChanged();
  };

  const handleToggleMySession = async () => {
    if (!currentUserBackendId) return;
    setListenBusy(true);
    if (myHostSession) {
      await endListenSession(myHostSession.id, currentUserBackendId);
      setMyHostSession(null);
      onToast?.('Ended listening session.');
      notifyListenSessionChanged();
    } else {
      const created = await createListenSession(currentUserBackendId);
      if (created) {
        setMyHostSession(created);
        playListenTogetherSound();
        onToast?.('Listen Together session started!');
        notifyListenSessionChanged();
      } else {
        onToast?.('Play something on Spotify first to start a session.');
      }
    }
    setListenBusy(false);
  };

  const handleListenWithPartner = async () => {
    if (!currentUserBackendId || !currentUserSpotifyConnected) {
      onToast?.('Connect Spotify in your profile to listen together.');
      return;
    }
    setListenBusy(true);
    try {
      const sessions = await fetchListenSessions().catch(() => []);
      const existing = sessions.find(
        (s) => s.hostUsername.toLowerCase() === partnerHandle.toLowerCase()
      );
      if (existing) {
        await joinListenSession(existing.id, currentUserBackendId);
        const sync = await syncMeToListenSession(existing.id, currentUserBackendId);
        playListenTogetherSound();
        onToast?.(
          sync.synced
            ? `Synced with @${partnerHandle}!`
            : sync.reason || "Couldn't sync Spotify playback."
        );
        const refreshed = await fetchListenSessions().catch(() => []);
        setPartnerSession(refreshed.find((s) => s.id === existing.id) ?? existing);
        notifyListenSessionChanged();
        return;
      }

      let peerId = partner?.backendId || '';
      if (!peerId && partnerHandle) {
        const lookedUp = await fetchUserByIdOrUsername(partnerHandle).catch(() => null);
        peerId = lookedUp?.id || '';
      }
      if (!peerId) {
        onToast?.(`Couldn't find @${partnerHandle}'s Spotify session right now.`);
        return;
      }

      const created = await createListenSession(peerId);
      if (!created) {
        onToast?.(`Ask @${partnerHandle} to start Listen Together, or make sure they are actively playing on Spotify.`);
        return;
      }

      const joined = await joinListenSession(created.id, currentUserBackendId);
      const sync = await syncMeToListenSession(created.id, currentUserBackendId);
      playListenTogetherSound();
      const nextSession = joined
        ? joined
        : {
            ...created,
            participants: created.participants.some(
              (p) => p.toLowerCase() === currentUserId.toLowerCase()
            )
              ? created.participants
              : [...created.participants, currentUserId],
          };
      setPartnerSession(nextSession);
      notifyListenSessionChanged();
      onToast?.(
        sync.synced
          ? `Listening together with @${partnerHandle}!`
          : sync.reason || "Session joined — open Spotify on your device to sync."
      );
    } finally {
      setListenBusy(false);
    }
  };

  const closeAllPopovers = () => {
    setPickerOpen(false);
    setSongSearchOpen(false);
    setGamePickerOpen(false);
    setWatchInviteOpen(false);
  };

  const processImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      onToast?.('Please choose an image file.');
      return;
    }
    setUploadingImage(true);
    try {
      const dataUrl = await resizeChatImageToDataUrl(file);
      if (isLiveSession) {
        const uploadedUrl = await uploadImageDataUrl(dataUrl);
        if (uploadedUrl) {
          setStagedImageUrl(uploadedUrl);
        } else {
          onToast?.('Could not upload image. Try a smaller photo.');
        }
      } else {
        setStagedImageUrl(dataUrl);
      }
    } catch {
      onToast?.('Could not read that image.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void processImageFile(file);
    e.target.value = '';
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((item) => item.type.startsWith('image/'));
    if (imgItem) {
      const file = imgItem.getAsFile();
      if (file) {
        e.preventDefault();
        void processImageFile(file);
      }
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processImageFile(file);
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (activeThread) {
      onTyping?.(activeThread.id, val.trim().length > 0);
    }

    if (val.startsWith('/song ')) {
      const q = val.slice(6);
      if (q.trim().length >= 2) {
        setSongInitialQuery(q.trim());
        setSongSearchOpen(true);
        setPickerOpen(false);
        setGamePickerOpen(false);
        setWatchInviteOpen(false);
      }
    } else if (val === '/game') {
      setDraft('');
      setGamePickerOpen(true);
      setPickerOpen(false);
      setSongSearchOpen(false);
      setWatchInviteOpen(false);
    } else if (val === '/watch') {
      setDraft('');
      setWatchInviteOpen(true);
      setPickerOpen(false);
      setSongSearchOpen(false);
      setGamePickerOpen(false);
    }
  };

  const insertMention = (maker: MakerProfile) => {
    if (!activeMention) return;
    const before = draft.slice(0, activeMention.startIndex);
    const after = draft.slice(activeMention.endIndex);
    setDraft(`${before}@${maker.handle} ${after}`);
    window.requestAnimationFrame(() => {
      textInputRef.current?.focus();
    });
  };

  const handleComposerKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (mentionCandidates.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setMentionIndex((i) => (i + 1) % mentionCandidates.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setMentionIndex((i) => (i - 1 + mentionCandidates.length) % mentionCandidates.length);
    } else if (e.key === 'Tab' || e.key === 'Enter') {
      e.preventDefault();
      insertMention(mentionCandidates[mentionIndex] ?? mentionCandidates[0]);
    } else if (e.key === 'Escape') {
      setMentionIndex(0);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!activeThread) return;
    const trimmed = draft.trim();
    if (!trimmed && !selectedSticker && !stagedImageUrl) return;
    onSendMessage(activeThread.id, {
      text: trimmed,
      stickerUrl: selectedSticker,
      imageUrl: stagedImageUrl,
      replyTo,
    });
    onTyping?.(activeThread.id, false);
    setDraft('');
    setSelectedSticker(undefined);
    setStagedImageUrl(undefined);
    setReplyTo(null);
    closeAllPopovers();
    forceScrollToBottom();
  };

  const handleSendSong = (songData: ChatSongData) => {
    if (!activeThread) return;
    onSendMessage(activeThread.id, {
      text: `🎵 ${songData.name} — ${songData.artists}`,
      songData,
      replyTo,
    });
    if (draft.startsWith('/song')) setDraft('');
    setReplyTo(null);
    setSongSearchOpen(false);
    forceScrollToBottom();
  };

  const botTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      botTimersRef.current.forEach((id) => window.clearTimeout(id));
      botTimersRef.current = [];
    };
  }, []);

  const handleStartTurnGame = (kind: DmTurnGameKind) => {
    if (!activeThread || !partner) return;
    const game = createInitialDmGame(kind, meDisplayHandle, partner.handle);
    onSendMessage(activeThread.id, {
      text: '',
      dmGame: game,
    });
    setGamePickerOpen(false);
    forceScrollToBottom();
    if (kind === 'elevator') {
      setActiveElevatorGameId(game.gameId);
    }
  };

  const handlePlayTurnMove = (nextState: DmTurnGameState) => {
    if (!activeThread || !partner) return;
    const targetThreadId = activeThread.id;
    onSendMessage(targetThreadId, {
      text: '',
      dmGame: nextState,
    });
    forceScrollToBottom();

    if (
      !isLiveSession &&
      nextState.winner === 0 &&
      nextState.kind !== 'elevator'
    ) {
      const botSlot = getPlayerSlot(nextState, partner.handle);
      const needsBotMove =
        botSlot !== null &&
        (nextState.kind === 'rps'
          ? !(botSlot === 1 ? nextState.rpsChoice1 : nextState.rpsChoice2)
          : nextState.nextTurn === botSlot);

      if (needsBotMove && botSlot) {
        const timerId = window.setTimeout(() => {
          const botNext = pickDemoBotMove(nextState, botSlot);
          if (botNext) {
            onSendMessage(targetThreadId, {
              text: '',
              dmGame: botNext,
              senderIdOverride: partner.id,
            });
          }
        }, 700);
        botTimersRef.current.push(timerId);
      }
    }
  };

  const handleSendWatchInvite = (watchInvite: WatchInviteData) => {
    if (!activeThread) return;
    onSendMessage(activeThread.id, {
      text: '',
      watchInvite,
      replyTo,
    });
    if (draft.startsWith('/watch')) setDraft('');
    setReplyTo(null);
    setWatchInviteOpen(false);
    forceScrollToBottom();
  };

  const viewerCountsByRoom = useMemo(() => {
    const out: Record<string, number> = {};
    for (const [room, list] of Object.entries(watchParticipantsByRoom)) {
      out[room] = list.length;
    }
    return out;
  }, [watchParticipantsByRoom]);

  const jumpToMessage = (messageId: string) => {
    const target = messageLogRef.current?.querySelector(
      `[data-msg-id="${CSS.escape(messageId)}"]`
    ) as HTMLElement | null;
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    window.setTimeout(() => {
      setHighlightedMsgId((curr) => (curr === messageId ? null : curr));
    }, 1200);
  };

  const effectivePartnerTrack =
    partnerTrack?.isPlaying && partnerTrack.trackName
      ? partnerTrack
      : partner?.listeningActivity?.isPlaying && partner.listeningActivity.trackName
      ? {
          isPlaying: true,
          trackName: partner.listeningActivity.trackName,
          artistNames: partner.listeningActivity.artistNames,
          albumArt: partner.listeningActivity.albumArt,
          trackUrl: partner.listeningActivity.trackUrl,
        }
      : partnerTrack;
  const showSpotifyBanner = Boolean(partnerSession || effectivePartnerTrack?.isPlaying);
  const normalizedPartnerRoblox = normalizeRobloxPresence(robloxPresence);
  const activeRobloxGame =
    normalizedPartnerRoblox &&
    (normalizedPartnerRoblox.state === 'in_game' ||
      normalizedPartnerRoblox.state === 'in_studio')
      ? normalizedPartnerRoblox
      : null;
  const activeSteamGame = steamNP?.playing?.gameName ? steamNP.playing : null;

  const meLower = currentUserId.toLowerCase();
  const meHandleLower = meDisplayHandle.toLowerCase();
  const isOutgoingMsg = (senderId: string) => {
    const s = senderId.toLowerCase();
    return s === meLower || s === meHandleLower;
  };
  const threadMessages = activeThread?.messages ?? [];
  let latestPartnerMsgIso: string | undefined;
  for (let i = threadMessages.length - 1; i >= 0; i--) {
    const msg = threadMessages[i];
    if (!isOutgoingMsg(msg.senderId) && msg.createdAtIso) {
      latestPartnerMsgIso = pickNewestTimestamp(latestPartnerMsgIso, msg.createdAtIso);
    }
  }
  const effectivePartnerLastActive = pickNewestTimestamp(
    pickNewestTimestamp(partner?.lastActive, partnerLastActive),
    latestPartnerMsgIso
  );
  const partnerActiveLabel = formatInstagramLastActive(
    partner ? { ...partner, lastActive: effectivePartnerLastActive } : null,
    nowTick
  );
  const latestGameMsgIdxById = useMemo(() => {
    const map = new Map<string, number>();
    threadMessages.forEach((m, idx) => {
      if (m.dmGame?.gameId) {
        map.set(m.dmGame.gameId, idx);
      }
    });
    return map;
  }, [threadMessages]);

  const visibleThreadMessages = useMemo(
    () =>
      threadMessages.filter(
        (m, idx) => !m.dmGame?.gameId || latestGameMsgIdxById.get(m.dmGame.gameId) === idx
      ),
    [threadMessages, latestGameMsgIdxById]
  );

  let lastOutgoingIdx = -1;
  let lastSeenOutgoingIdx = -1;
  for (let i = 0; i < visibleThreadMessages.length; i++) {
    const m = visibleThreadMessages[i];
    if (isOutgoingMsg(m.senderId) && m.deliveryStatus !== 'failed') {
      lastOutgoingIdx = i;
      if (m.seenByPeer) {
        lastSeenOutgoingIdx = i;
      }
    }
  }
  const latestNonFailedMsg = [...visibleThreadMessages]
    .reverse()
    .find((m) => m.deliveryStatus !== 'failed');
  const latestMsgIsOutgoing = Boolean(
    latestNonFailedMsg && isOutgoingMsg(latestNonFailedMsg.senderId)
  );

  const lastVisibleMsg = visibleThreadMessages[visibleThreadMessages.length - 1];
  const lastVisibleMsgIsOutgoing = Boolean(
    lastVisibleMsg && isOutgoingMsg(lastVisibleMsg.senderId)
  );
  const dmScrollContentKey = [
    visibleThreadMessages.length,
    lastVisibleMsg?.id ?? '',
    lastVisibleMsg?.deliveryStatus ?? '',
    lastVisibleMsg?.seenByPeer ? 'seen' : 'unseen',
    lastVisibleMsg?.seenAt ?? '',
    lastSeenOutgoingIdx,
    typingUsers.length,
  ].join('|');

  const {
    scrollRef: messageLogRef,
    contentRef: messageContentRef,
    handleScroll: handleMessageScroll,
    forceScrollToBottom,
  } = useChatAutoScroll({
    scopeKey: activeThread?.id ?? '',
    contentKey: dmScrollContentKey,
    lastMessageIsOutgoing: lastVisibleMsgIsOutgoing,
  });

  const meForNotes = currentUser ?? meMaker;
  const friendsWithNotes = useMemo(() => {
    return Object.values(makersById).filter(
      (m) =>
        m.online &&
        m.id !== currentUserId &&
        m.handle.toLowerCase() !== meDisplayHandle.toLowerCase() &&
        Boolean(m.customMood && (m.customMood.text || m.customMood.stickerUrl))
    );
  }, [makersById, currentUserId, meDisplayHandle]);

  return (
    <div
      className="rounded-2xl border overflow-hidden grid grid-cols-1 grid-rows-[auto_minmax(0,1fr)] h-[calc(100dvh-5.5rem)] sm:h-[calc(100dvh-6.5rem)] md:grid-cols-12 md:grid-rows-[minmax(0,1fr)] md:h-[calc(100dvh-7rem)] w-full max-w-full min-w-0"
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
      }}
    >
      {/* Left Instagram Direct Inbox */}
      <aside
        className="md:col-span-4 border-b md:border-b-0 md:border-r flex flex-col min-w-0 min-h-0 max-h-[30dvh] md:max-h-none overflow-y-auto overflow-x-hidden overscroll-x-none md:overflow-hidden studio-scrollbar"
        style={{
          borderColor: 'var(--studio-border)',
          backgroundColor: 'var(--studio-surface)',
        }}
      >
        {/* IG Inbox Top Bar */}
        <div className="px-4 pt-4 pb-2.5 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-display text-base font-bold truncate">
                @{meDisplayHandle}
              </div>
              <div
                className="text-[11px] font-medium"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                Messages
              </div>
            </div>

            {onStartThreadWithMaker && (
              <button
                type="button"
                onClick={() => setNewChatOpen((o) => !o)}
                aria-label="New direct message"
                title="New message"
                className="p-2 rounded-full border studio-smooth cursor-pointer hover:opacity-80"
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundColor: newChatOpen
                    ? 'var(--studio-surface-muted)'
                    : 'transparent',
                }}
              >
                <SquarePen size={15} />
              </button>
            )}
          </div>

          {newChatOpen && onStartThreadWithMaker && (
            <div
              className="rounded-xl border p-2 space-y-1 max-h-44 overflow-y-auto studio-scrollbar"
              style={{
                backgroundColor: 'var(--studio-surface-muted)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <div
                className="px-2 py-0.5 text-[10px] font-mono-tabular uppercase tracking-wider"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                Message someone
              </div>
              {otherMakersForNewChat.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onStartThreadWithMaker(m.id);
                    setNewChatOpen(false);
                  }}
                  className="w-full px-2 py-1.5 rounded-lg flex items-center gap-2 text-left text-xs hover:opacity-85 cursor-pointer"
                  style={{ backgroundColor: 'var(--studio-surface)' }}
                >
                  <MakerAvatar maker={m} size="xs" showOnlineDot />
                  <span className="font-medium truncate flex-1">{m.name}</span>
                  <span
                    className="text-[11px] font-mono-tabular shrink-0"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    @{m.handle}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Instagram-style Single-Row Notes with Floating Thought Bubbles */}
          {(onOpenMoodPicker || friendsWithNotes.length > 0) && (
            <div
              className="flex flex-nowrap items-end gap-3 overflow-x-auto no-scrollbar pt-2 pb-1 -mx-1 px-1"
              aria-label="Mood notes"
            >
              {meForNotes && meForNotes.online && onOpenMoodPicker && (
                <button
                  type="button"
                  onClick={onOpenMoodPicker}
                  className="flex flex-col items-center shrink-0 w-[68px] group cursor-pointer"
                  aria-label={
                    meForNotes.customMood ? 'Edit your mood note' : 'Share a mood note'
                  }
                >
                  <div className="relative z-10 -mb-2.5 flex flex-col items-center">
                    <div
                      className="px-2.5 py-1.5 rounded-2xl text-[10px] leading-[1.15] max-w-[74px] flex items-center gap-1 shadow-sm"
                      style={{
                        backgroundColor: 'var(--studio-surface-muted)',
                        color: meForNotes.customMood
                          ? 'var(--studio-ink)'
                          : 'var(--studio-ink-muted)',
                      }}
                    >
                      {meForNotes.customMood?.stickerUrl && (
                        <img
                          src={meForNotes.customMood.stickerUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-3.5 h-3.5 object-contain shrink-0"
                        />
                      )}
                      <span className="truncate font-medium text-center">
                        {meForNotes.customMood?.text || 'Note…'}
                      </span>
                    </div>
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full -mt-0.5 self-start ml-3 shadow-xs"
                      style={{ backgroundColor: 'var(--studio-surface-muted)' }}
                    />
                  </div>
                  <div className="group-hover:scale-105 studio-smooth">
                    <MakerAvatar maker={meForNotes} size="inbox" showOnlineDot />
                  </div>
                  <span
                    className="text-[10px] truncate max-w-[66px] mt-1"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    Your note
                  </span>
                </button>
              )}

              {friendsWithNotes.map((friend) => (
                <button
                  key={friend.id}
                  type="button"
                  onClick={() => {
                    const existing = threads.find(
                      (t) =>
                        t.participantId.toLowerCase() === friend.id.toLowerCase() ||
                        t.participantId.toLowerCase() === friend.handle.toLowerCase()
                    );
                    if (existing) {
                      onSelectThread(existing.id);
                    } else {
                      onStartThreadWithMaker?.(friend.id);
                    }
                  }}
                  className="flex flex-col items-center shrink-0 w-[68px] group cursor-pointer"
                  title={`${friend.name}: ${friend.customMood?.text || 'Mood'}`}
                >
                  <div className="relative z-10 -mb-2.5 flex flex-col items-center">
                    <div
                      className="px-2.5 py-1.5 rounded-2xl text-[10px] leading-[1.15] max-w-[74px] flex items-center gap-1 shadow-sm"
                      style={{
                        backgroundColor: 'var(--studio-surface-muted)',
                        color: 'var(--studio-ink)',
                      }}
                    >
                      {friend.customMood?.stickerUrl && (
                        <img
                          src={friend.customMood.stickerUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-3.5 h-3.5 object-contain shrink-0"
                        />
                      )}
                      <span className="truncate font-medium text-center">
                        {friend.customMood?.text || 'Mood'}
                      </span>
                    </div>
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full -mt-0.5 self-start ml-3 shadow-xs"
                      style={{ backgroundColor: 'var(--studio-surface-muted)' }}
                    />
                  </div>
                  <div className="group-hover:scale-105 studio-smooth">
                    <MakerAvatar maker={friend} size="inbox" showOnlineDot />
                  </div>
                  <span
                    className="text-[10px] truncate max-w-[66px] mt-1"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    @{friend.handle}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* IG Search Input */}
          <div
            className="flex items-center gap-2 px-3 py-1.5 rounded-full border"
            style={{
              backgroundColor: 'var(--studio-surface-muted)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <Search size={13} style={{ color: 'var(--studio-ink-muted)' }} />
            <input
              type="search"
              value={threadSearch}
              onChange={(e) => setThreadSearch(e.target.value)}
              placeholder="Search messages"
              aria-label="Search direct messages"
              className="w-full bg-transparent text-xs focus:outline-none"
            />
          </div>
        </div>

        {/* Thread List */}
        <div className="md:flex-1 md:min-h-0 md:overflow-y-auto md:overflow-x-hidden overscroll-x-none studio-scrollbar px-2 pb-3 space-y-0.5 min-w-0">
          {filteredThreads.length === 0 ? (
            <p
              className="px-3 py-6 text-xs text-center"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              No matching conversations.
            </p>
          ) : (
            filteredThreads.map((thread) => {
              const person = resolveParticipantMaker(thread.participantId);
              const isActive = thread.id.toLowerCase() === activeThread?.id.toLowerCase();
              const lastMsg = thread.messages[thread.messages.length - 1];
              const isUnread = thread.unreadCount > 0;
              const previewText = lastMsg
                ? lastMsg.callLog
                  ? getCallLogPreviewText(lastMsg.callLog, meDisplayHandle)
                  : `${
                      lastMsg.deliveryStatus === 'failed'
                        ? 'Not sent · '
                        : lastMsg.dmGame
                        ? ''
                        : isOutgoingMsg(lastMsg.senderId)
                        ? 'You: '
                        : ''
                    }${
                      lastMsg.text ||
                      (lastMsg.dmGame
                        ? getDmGamePreviewText(lastMsg.dmGame, meDisplayHandle)
                        : lastMsg.watchInvite
                        ? `Watch Party: ${lastMsg.watchInvite.partyTitle}`
                        : lastMsg.songData
                        ? `Shared ${lastMsg.songData.name}`
                        : lastMsg.imageUrl
                        ? 'Sent a photo'
                        : lastMsg.stickerUrl
                        ? 'Sent a sticker'
                        : 'Message')
                    }`
                : person.online
                ? 'Active now'
                : 'Start a conversation';
              const rowRelTime = lastMsg
                ? formatCompactRelativeTime(lastMsg.createdAtIso || lastMsg.createdAt, nowTick)
                : '';

              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => onSelectThread(thread.id)}
                  className="w-full px-3 py-2.5 rounded-xl text-left flex items-center gap-3 studio-smooth cursor-pointer hover:bg-[color-mix(in_srgb,var(--studio-ink)_4%,transparent)]"
                  style={{
                    backgroundColor: isActive
                      ? 'color-mix(in srgb, var(--studio-ink) 6%, transparent)'
                      : undefined,
                  }}
                >
                  <MakerAvatar
                    maker={person}
                    size="inbox"
                    showOnlineDot
                    dotBorderColor={
                      isActive ? 'var(--studio-surface-muted)' : 'var(--studio-surface)'
                    }
                  />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1 min-w-0">
                      <span
                        className={`text-sm truncate min-w-0 ${
                          isUnread ? 'font-bold' : 'font-semibold'
                        }`}
                      >
                        {person.name}
                      </span>
                      {(() => {
                        const rowStreak =
                          streakByThreadId[thread.id] ??
                          evaluateDmStreak(
                            dmStreaks[person.handle.toLowerCase()] ||
                              dmStreaks[thread.participantId.toLowerCase()]
                          );
                        return (
                          <DmStreakBadge
                            days={rowStreak.days}
                            status={rowStreak.status}
                            partnerName={person.name}
                            meSentToday={rowStreak.meSentToday}
                            peerSentToday={rowStreak.peerSentToday}
                          />
                        );
                      })()}
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex items-center gap-1 min-w-0 flex-1">
                        <p
                          className={`text-xs truncate min-w-0 ${isUnread ? 'font-semibold' : ''}`}
                          style={{
                            color: isUnread
                              ? 'var(--studio-ink)'
                              : 'var(--studio-ink-muted)',
                          }}
                        >
                          {previewText}
                        </p>
                        {rowRelTime && (
                          <span
                            className="text-[11px] font-mono-tabular shrink-0 whitespace-nowrap"
                            style={{ color: 'var(--studio-ink-muted)' }}
                          >
                            · {rowRelTime}
                          </span>
                        )}
                      </div>

                      {isUnread && (
                        <span
                          aria-label={`${thread.unreadCount} unread messages`}
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: 'var(--studio-accent)' }}
                        />
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Active Instagram Direct Thread */}
      {activeThread && partner ? (
        <div
          className="md:col-span-8 flex flex-col min-w-0 max-w-full min-h-0 h-full overflow-hidden relative"
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
        >
          {dragOver && (
            <div
              className="absolute inset-0 z-30 flex items-center justify-center border-2 border-dashed rounded-2xl pointer-events-none"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--studio-surface) 88%, transparent)',
                borderColor: 'var(--studio-accent)',
              }}
            >
              <span className="font-display text-sm font-bold">
                Drop image to send to @{partner.handle}
              </span>
            </div>
          )}

          {/* IG Chat Header */}
          <header
            className="px-4 sm:px-5 py-3 border-b flex items-center justify-between gap-2 shrink-0"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <button
              type="button"
              onClick={() => onOpenMaker(partner.id)}
              className="flex items-center gap-3 text-left cursor-pointer hover:opacity-80 studio-smooth min-w-0"
            >
              <MakerAvatar
                maker={
                  partnerTrack?.isPlaying && partnerTrack.trackName
                    ? {
                        ...partner,
                        listeningActivity: {
                          trackName: partnerTrack.trackName,
                          artistNames: partnerTrack.artistNames || partnerTrack.artistName,
                          albumArt: partnerTrack.albumArt,
                          trackUrl: partnerTrack.trackUrl,
                          isPlaying: true,
                        },
                      }
                    : partner
                }
                size="md"
                showOnlineDot
              />
              <div className="min-w-0">
                <div className="font-display text-sm font-bold truncate flex items-center gap-1">
                  <span className="truncate">{partner.name}</span>
                  {(() => {
                    const headerStreak = evaluateDmStreak(
                      dmStreaks[partner.handle.toLowerCase()] ||
                        dmStreaks[partner.id.toLowerCase()]
                    );
                    return (
                      <DmStreakBadge
                        days={headerStreak.days}
                        status={headerStreak.status}
                        partnerName={partner.name}
                        meSentToday={headerStreak.meSentToday}
                        peerSentToday={headerStreak.peerSentToday}
                      />
                    );
                  })()}
                  <span
                    className="text-xs font-mono-tabular font-normal shrink-0 ml-0.5"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    @{partner.handle}
                  </span>
                  {getRelationshipStatus(currentUser ?? meMaker, partner) === 'friends' && (
                    <span
                      title="Friends (mutual follow)"
                      className="inline-flex items-center gap-0.5 text-[10px] font-semibold shrink-0 ml-1"
                      style={{ color: 'var(--studio-online)' }}
                    >
                      <Users size={10} />
                      <span>Friends</span>
                    </span>
                  )}
                </div>
                {(() => {
                  const hasMood = Boolean(
                    partner.online &&
                      partner.customMood &&
                      (partner.customMood.text || partner.customMood.stickerUrl)
                  );
                  const listeningTrack =
                    partnerTrack?.isPlaying && partnerTrack.trackName
                      ? partnerTrack.trackName
                      : partner.listeningActivity?.isPlaying
                      ? partner.listeningActivity.trackName
                      : null;
                  const watchingTitle =
                    partner.watchActivity?.mediaTitle ||
                    partner.watchActivity?.partyTitle ||
                    null;
                  const callLabel = partner.callActivity?.callId
                    ? partner.callActivity.label
                    : null;
                  const robloxLabel =
                    partner.robloxActivity &&
                    (partner.robloxActivity.state === 'in_game' ||
                      partner.robloxActivity.state === 'in_studio')
                      ? partner.robloxActivity.gameName ||
                        (partner.robloxActivity.state === 'in_studio'
                          ? 'Roblox Studio'
                          : 'Roblox')
                      : null;

                  const topActivityIcon = listeningTrack ? (
                    <Music size={11} className="shrink-0 text-[#1DB954]" />
                  ) : watchingTitle ? (
                    <Tv
                      size={11}
                      className="shrink-0"
                      style={{ color: 'var(--studio-accent)' }}
                    />
                  ) : callLabel ? (
                    <Phone
                      size={11}
                      className="shrink-0"
                      style={{ color: 'var(--studio-online)' }}
                    />
                  ) : robloxLabel ? (
                    <Gamepad2 size={11} className="shrink-0 text-[#16a34a]" />
                  ) : null;

                  if (hasMood && partner.customMood) {
                    return (
                      <div
                        data-testid="dm-header-active-status"
                        className="text-xs truncate flex items-center gap-1.5"
                        style={{ color: 'var(--studio-ink)' }}
                        title={partner.customMood.text || 'Mood'}
                      >
                        {topActivityIcon}
                        {partner.customMood.stickerUrl && (
                          <img
                            src={partner.customMood.stickerUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-3.5 h-3.5 object-contain shrink-0"
                          />
                        )}
                        <span className="truncate font-medium">
                          {partner.customMood.text || 'Mood'}
                        </span>
                      </div>
                    );
                  }

                  if (listeningTrack) {
                    return (
                      <div className="text-xs truncate flex items-center gap-1 text-[#1DB954] font-medium">
                        <Music size={11} className="shrink-0" />
                        <span className="truncate">
                          Listening to <strong className="font-semibold">{listeningTrack}</strong>
                        </span>
                      </div>
                    );
                  }

                  if (watchingTitle) {
                    return (
                      <div
                        className="text-xs truncate flex items-center gap-1 font-medium"
                        style={{ color: 'var(--studio-accent)' }}
                      >
                        <Tv size={11} className="shrink-0" />
                        <span className="truncate">
                          Watching <strong className="font-semibold">{watchingTitle}</strong>
                        </span>
                      </div>
                    );
                  }

                  if (callLabel) {
                    return (
                      <div
                        className="text-xs truncate flex items-center gap-1 font-medium"
                        style={{ color: 'var(--studio-online)' }}
                      >
                        <Phone size={11} className="shrink-0" />
                        <span className="truncate">
                          In <strong className="font-semibold">{callLabel}</strong>
                        </span>
                      </div>
                    );
                  }

                  if (robloxLabel) {
                    return (
                      <div className="text-xs truncate flex items-center gap-1 font-medium text-[#16a34a]">
                        <Gamepad2 size={11} className="shrink-0" />
                        <span className="truncate">
                          Playing <strong className="font-semibold">{robloxLabel}</strong>
                        </span>
                      </div>
                    );
                  }

                  return (
                    <div
                      data-testid="dm-header-active-status"
                      className="text-xs truncate flex items-center gap-1.5"
                      style={{
                        color: partner.online
                          ? 'var(--studio-online)'
                          : 'var(--studio-ink-muted)',
                      }}
                    >
                      <span>{partnerActiveLabel}</span>
                    </div>
                  );
                })()}
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {isLiveSession &&
                currentUserSpotifyConnected &&
                (!showSpotifyBanner || myHostSession) && (
                <button
                  type="button"
                  disabled={listenBusy}
                  onClick={handleToggleMySession}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold studio-smooth cursor-pointer shrink-0 disabled:opacity-50"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor: myHostSession
                      ? 'rgba(16, 185, 129, 0.12)'
                      : 'var(--studio-surface-muted)',
                    color: myHostSession ? '#10b981' : 'var(--studio-ink)',
                  }}
                >
                  <Radio size={13} />
                  <span>{myHostSession ? 'Listening Live' : 'Listen Together'}</span>
                </button>
              )}

              {(() => {
                const inCallWithPartner = Boolean(
                  activeCall &&
                    activeCall.kind === 'dm' &&
                    partner &&
                    activeCall.partnerHandle?.toLowerCase() === partner.handle.toLowerCase()
                );
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (!partner) return;
                        if (inCallWithPartner) {
                          onExpandCall?.();
                        } else if (onStartCall) {
                          onStartCall(partner, { video: false, dmThreadId: activeThread.id });
                        } else {
                          onToast?.('Sign in to start a voice call.');
                        }
                      }}
                      aria-label={
                        inCallWithPartner
                          ? `Expand voice call with ${partner.name}`
                          : `Start voice call with ${partner.name}`
                      }
                      title={inCallWithPartner ? 'In call — click to expand' : 'Start voice call'}
                      className="w-9 h-9 rounded-xl border border-b-[2px] flex items-center justify-center cursor-pointer transition-[transform,opacity,background-color] duration-100 hover:opacity-85 active:translate-y-[1px] active:border-b focus-visible:outline-2 focus-visible:outline-offset-2"
                      style={{
                        borderColor: inCallWithPartner
                          ? 'color-mix(in srgb, var(--studio-online) 45%, transparent)'
                          : 'var(--studio-border)',
                        borderBottomColor: inCallWithPartner
                          ? 'color-mix(in srgb, var(--studio-online) 60%, transparent)'
                          : 'color-mix(in srgb, var(--studio-ink) 18%, var(--studio-border))',
                        backgroundColor: inCallWithPartner
                          ? 'color-mix(in srgb, var(--studio-online) 12%, transparent)'
                          : 'var(--studio-surface-muted)',
                        color: inCallWithPartner ? 'var(--studio-online)' : 'var(--studio-ink)',
                        outlineColor: 'var(--studio-accent)',
                      }}
                    >
                      <Phone size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!partner) return;
                        if (inCallWithPartner) {
                          onToggleCallCamera?.();
                        } else if (onStartCall) {
                          onStartCall(partner, { video: true, dmThreadId: activeThread.id });
                        } else {
                          onToast?.('Sign in to start a video call.');
                        }
                      }}
                      aria-label={
                        inCallWithPartner
                          ? 'Toggle camera in call'
                          : `Start video call with ${partner.name}`
                      }
                      title={inCallWithPartner ? 'Toggle video' : 'Start video call'}
                      className="w-9 h-9 rounded-xl border border-b-[2px] flex items-center justify-center cursor-pointer transition-[transform,opacity,background-color] duration-100 hover:opacity-85 active:translate-y-[1px] active:border-b focus-visible:outline-2 focus-visible:outline-offset-2"
                      style={{
                        borderColor:
                          inCallWithPartner && activeCall?.videoEnabled
                            ? 'color-mix(in srgb, var(--studio-online) 45%, transparent)'
                            : 'var(--studio-border)',
                        borderBottomColor:
                          inCallWithPartner && activeCall?.videoEnabled
                            ? 'color-mix(in srgb, var(--studio-online) 60%, transparent)'
                            : 'color-mix(in srgb, var(--studio-ink) 18%, var(--studio-border))',
                        backgroundColor:
                          inCallWithPartner && activeCall?.videoEnabled
                            ? 'color-mix(in srgb, var(--studio-online) 12%, transparent)'
                            : 'var(--studio-surface-muted)',
                        color:
                          inCallWithPartner && activeCall?.videoEnabled
                            ? 'var(--studio-online)'
                            : 'var(--studio-ink)',
                        outlineColor: 'var(--studio-accent)',
                      }}
                    >
                      <Video size={15} />
                    </button>
                  </>
                );
              })()}
            </div>
          </header>

          {/* Active DM Call Stage */}
          {activeCall &&
            activeCall.kind === 'dm' &&
            activeCall.partnerHandle?.toLowerCase() === partner.handle.toLowerCase() && (
              <CallStageView
                call={activeCall}
                participants={callParticipants}
                currentUser={
                  currentUser ?? {
                    id: currentUserId || 'me',
                    name: currentUserHandle || 'You',
                    handle: currentUserHandle || 'me',
                    avatarColor: '#666159',
                    avatarInitials: (currentUserHandle || 'ME').slice(0, 2).toUpperCase(),
                    role: '',
                    bio: '',
                    streakDays: 0,
                    online: true,
                    statusText: '',
                    following: false,
                  }
                }
                makersById={makersById}
                localStream={callLocalStream}
                screenStream={callScreenStream}
                remoteStreamsByHandle={callRemoteStreamsByHandle}
                remoteScreenStreamsByHandle={callRemoteScreenStreamsByHandle}
                speakingByHandle={callSpeakingByHandle}
                callDurationSec={callDurationSec}
                callVolume={callVolume}
                onChangeCallVolume={onChangeCallVolume}
                variant="dm-inline"
                onToggleMute={() => onToggleCallMute?.()}
                onToggleDeafen={() => onToggleCallDeafen?.()}
                onToggleCamera={() => onToggleCallCamera?.()}
                onToggleScreenShare={() => onToggleCallScreenShare?.()}
                onToggleExpand={() => onExpandCall?.()}
                onLeave={() => onLeaveCall?.()}
              />
            )}

          {/* Partner Spotify Now Playing / Listen Together Green Gradient Banner */}
          {showSpotifyBanner && (
            <DmListenBanner
              partnerHandle={partner.handle}
              track={effectivePartnerTrack}
              session={partnerSession}
              currentUsername={currentUserId}
              busy={listenBusy}
              onJoinAndSync={handleJoinAndSync}
              onSync={handleSync}
              onLeave={handleLeave}
              onEndSession={handleEndSession}
              onStartWithPartner={handleListenWithPartner}
            />
          )}

          {/* Partner Game Presence Banner (Roblox / Steam) */}
          {(activeRobloxGame || activeSteamGame) && (
            <div
              className="px-4 py-2 border-b flex items-center gap-2.5 text-xs shrink-0"
              style={{
                backgroundColor: 'var(--studio-surface-muted)',
                borderColor: 'var(--studio-border)',
              }}
            >
              {activeRobloxGame?.gameIconUrl ? (
                <img
                  src={activeRobloxGame.gameIconUrl}
                  alt={activeRobloxGame.gameName || 'Roblox'}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-lg object-cover shrink-0"
                />
              ) : (
                <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-rose-500/10 text-rose-500 shrink-0">
                  <Gamepad2 size={14} />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <span className="font-mono-tabular text-[10px] uppercase tracking-wider text-rose-500 font-semibold mr-2">
                  {activeRobloxGame
                    ? activeRobloxGame.state === 'in_studio'
                      ? 'In Roblox Studio'
                      : 'Playing on Roblox'
                    : 'Playing on Steam'}
                </span>
                <span className="font-semibold truncate">
                  {activeRobloxGame
                    ? activeRobloxGame.gameName || 'Roblox'
                    : activeSteamGame?.gameName}
                </span>
              </div>
            </div>
          )}

          {/* IG Direct Message Stream */}
          <div
            ref={messageLogRef}
            onScroll={handleMessageScroll}
            className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden overscroll-x-none studio-scrollbar p-4 sm:p-5 flex flex-col"
          >
            <div ref={messageContentRef} className="flex flex-col min-w-0 w-full">
            {/* IG Mini Profile Intro at top of DM */}
            <div className="flex flex-col items-center text-center py-4 mb-4">
              <MakerAvatar maker={partner} size="lg" />
              <div className="font-display text-sm font-bold mt-2">{partner.name}</div>
              <div
                className="text-xs font-mono-tabular"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                @{partner.handle}
              </div>
              <button
                type="button"
                onClick={() => onOpenMaker(partner.id)}
                className="mt-2.5 px-3.5 py-1.5 rounded-xl border border-b-[2px] text-xs font-semibold cursor-pointer transition-[transform,opacity] duration-100 hover:opacity-85 active:translate-y-[1px] active:border-b"
                style={{
                  borderColor: 'var(--studio-border)',
                  borderBottomColor: 'color-mix(in srgb, var(--studio-ink) 18%, var(--studio-border))',
                  backgroundColor: 'var(--studio-surface-muted)',
                }}
              >
                View profile
              </button>
            </div>

            {visibleThreadMessages.length === 0 ? (
              <p
                className="text-sm text-center py-6"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                Say hello to {partner.name} to start your direct thread.
              </p>
            ) : (
              <div className="flex flex-col">
                {visibleThreadMessages.map((msg, idx) => {
                  const isMe = isOutgoingMsg(msg.senderId);
                  const prevMsg = visibleThreadMessages[idx - 1];
                  const nextMsg = visibleThreadMessages[idx + 1];
                  const prevSameSender =
                    !prevMsg?.callLog &&
                    (prevMsg?.senderId || '').toLowerCase() === msg.senderId.toLowerCase();
                  const nextSameSender =
                    !nextMsg?.callLog &&
                    (nextMsg?.senderId || '').toLowerCase() === msg.senderId.toLowerCase();
                  const senderHandle =
                    makersById[msg.senderId]?.handle ||
                    makersByLowerKey.get(msg.senderId.toLowerCase())?.handle ||
                    msg.senderId;
                  const isHighlighted = highlightedMsgId === msg.id;
                  const displayTime = formatClockTime(msg.createdAt);
                  const displaySeenAt = msg.seenAt ? formatClockTime(msg.seenAt) : '';

                  const isFailed = msg.deliveryStatus === 'failed';
                  const showSeenBelow =
                    isMe &&
                    !isFailed &&
                    !msg.callLog &&
                    ((idx === lastSeenOutgoingIdx && msg.seenByPeer) ||
                      (idx === lastOutgoingIdx && latestMsgIsOutgoing && !msg.seenByPeer));

                  const bubbleRoundClass = isMe
                    ? `rounded-[20px] ${
                        prevSameSender ? 'rounded-tr-[6px]' : ''
                      } ${nextSameSender || msg.imageUrl || msg.stickerUrl ? 'rounded-br-[6px]' : ''}`
                    : `rounded-[20px] ${
                        prevSameSender ? 'rounded-tl-[6px]' : ''
                      } ${nextSameSender || msg.imageUrl || msg.stickerUrl ? 'rounded-bl-[6px]' : ''}`;

                  if (msg.callLog) {
                    return (
                      <div key={msg.id} data-msg-id={msg.id} className="w-full">
                        <DmCallLogCard
                          log={msg.callLog}
                          currentUserHandle={meDisplayHandle}
                          partner={partner}
                          timestamp={displayTime}
                          onOpenMaker={onOpenMaker}
                          onCallBack={
                            onStartCall
                              ? (video) =>
                                  onStartCall(partner, {
                                    video,
                                    dmThreadId: activeThread.id,
                                  })
                              : undefined
                          }
                        />
                      </div>
                    );
                  }

                  return (
                    <div
                      key={msg.id}
                      data-msg-id={msg.id}
                      onDoubleClick={(e) => {
                        if ((e.target as HTMLElement).closest('button, a, input, textarea')) return;
                        triggerHeartReaction(msg.id);
                      }}
                      onTouchEnd={(e) => {
                        if ((e.target as HTMLElement).closest('button, a, input, textarea')) return;
                        const now = Date.now();
                        const prev = lastTapRef.current;
                        if (prev && prev.msgId === msg.id && now - prev.ts < 300) {
                          lastTapRef.current = null;
                          triggerHeartReaction(msg.id);
                        } else {
                          lastTapRef.current = { msgId: msg.id, ts: now };
                        }
                      }}
                      className={`group flex flex-col rounded-xl transition-colors ${
                        prevSameSender ? 'mt-[3px]' : idx === 0 ? 'mt-0' : 'mt-3.5'
                      } ${isMe ? 'items-end' : 'items-start'}`}
                      style={{
                        backgroundColor: isHighlighted
                          ? 'var(--studio-surface-muted)'
                          : 'transparent',
                      }}
                    >
                      <div
                        className={`flex items-end gap-2 max-w-[85%] ${
                          isMe ? 'flex-row-reverse' : 'flex-row'
                        }`}
                      >
                        {!isMe && (
                          <div className="w-6 shrink-0 flex items-end">
                            {!nextSameSender ? (
                              <button
                                type="button"
                                onClick={() => onOpenMaker(partner.id)}
                                aria-label={`View @${partner.handle} profile`}
                                className="cursor-pointer hover:opacity-85"
                              >
                                <MakerAvatar maker={partner} size="xs" />
                              </button>
                            ) : null}
                          </div>
                        )}

                        <div
                          className={`relative min-w-0 flex flex-col gap-1 ${
                            isMe ? 'items-end' : 'items-start'
                          }`}
                        >
                          {heartBurst?.msgId === msg.id && (
                            <span
                              key={heartBurst.nonce}
                              aria-hidden="true"
                              className="pointer-events-none absolute left-1/2 top-1/2 z-20 animate-heart-pop drop-shadow-md"
                            >
                              <Heart size={34} className="fill-rose-500 text-rose-500" />
                            </span>
                          )}
                          {msg.watchInvite ? (
                            <div>
                              {msg.replyTo && (
                                <ChatReplyQuote
                                  replyTo={msg.replyTo}
                                  onJump={jumpToMessage}
                                  onOpenAuthor={onOpenMaker}
                                />
                              )}
                              <ChatWatchInviteCard
                                invite={msg.watchInvite}
                                liveParties={watchParties}
                                viewerCountsByRoom={viewerCountsByRoom}
                                onJoinWatchParty={onJoinWatchParty}
                              />
                            </div>
                          ) : msg.songData ? (
                            <div>
                              {msg.replyTo && (
                                <ChatReplyQuote
                                  replyTo={msg.replyTo}
                                  onJump={jumpToMessage}
                                  onOpenAuthor={onOpenMaker}
                                />
                              )}
                              <ChatSongCard song={msg.songData} />
                            </div>
                          ) : msg.dmGame ? (
                            <div>
                              {msg.replyTo && (
                                <ChatReplyQuote
                                  replyTo={msg.replyTo}
                                  onJump={jumpToMessage}
                                  onOpenAuthor={onOpenMaker}
                                />
                              )}
                              <DmTurnGameCard
                                game={msg.dmGame}
                                currentUserHandle={meDisplayHandle}
                                partnerName={partner.name}
                                isElevatorFullScreen={
                                  activeElevatorGameId === msg.dmGame.gameId
                                }
                                onOpenElevatorFullScreen={(gameId) =>
                                  setActiveElevatorGameId(gameId)
                                }
                                onCloseElevatorFullScreen={() =>
                                  setActiveElevatorGameId(null)
                                }
                                onPlayMove={handlePlayTurnMove}
                                onRematch={(kind) => handleStartTurnGame(kind)}
                              />
                            </div>
                          ) : msg.gameData ? (
                            <div>
                              {msg.replyTo && (
                                <ChatReplyQuote
                                  replyTo={msg.replyTo}
                                  onJump={jumpToMessage}
                                  onOpenAuthor={onOpenMaker}
                                />
                              )}
                              <ChatGameCard
                                messageId={msg.id}
                                game={msg.gameData}
                                onPromptReply={() => {
                                  setReplyTo({
                                    id: msg.id,
                                    author: senderHandle,
                                    body: msg.gameData?.prompt || msg.text,
                                  });
                                  textInputRef.current?.focus();
                                }}
                              />
                            </div>
                          ) : (
                            (msg.text || msg.replyTo) && (
                              <div
                                title={displayTime}
                                className={`px-3.5 py-2 text-sm leading-relaxed max-w-full min-w-0 break-words [overflow-wrap:anywhere] ${bubbleRoundClass} ${
                                  isFailed ? 'opacity-80 ring-1 ring-red-500/55' : ''
                                }`}
                                style={{
                                  backgroundColor: isMe
                                    ? 'var(--studio-accent)'
                                    : 'var(--studio-surface-muted)',
                                  color: isMe
                                    ? 'var(--studio-accent-ink)'
                                    : 'var(--studio-ink)',
                                }}
                              >
                                {msg.replyTo && (
                                  <ChatReplyQuote
                                    replyTo={msg.replyTo}
                                    inverted={isMe}
                                    onJump={jumpToMessage}
                                    onOpenAuthor={onOpenMaker}
                                  />
                                )}
                                {msg.text && (
                                  <ChatRichMessageText
                                    text={msg.text}
                                    inverted={isMe}
                                    makersById={makersById}
                                    onOpenMaker={onOpenMaker}
                                  />
                                )}
                              </div>
                            )
                          )}

                          {msg.imageUrl && (
                            <ChatImageAttachment
                              imageUrl={msg.imageUrl}
                              onOpen={(url) => setLightboxUrl(url)}
                            />
                          )}

                          {msg.stickerUrl && (
                            <img
                              src={msg.stickerUrl}
                              alt="Direct message cat sticker"
                              referrerPolicy="no-referrer"
                              className="w-28 h-28 object-contain sticker-outline-safe block"
                            />
                          )}
                        </div>

                        <div className="flex items-center gap-1 self-center shrink-0">
                          <span
                            className="text-[10px] font-mono-tabular whitespace-nowrap opacity-0 group-hover:opacity-75 transition-opacity hidden sm:inline"
                            style={{ color: 'var(--studio-ink-muted)' }}
                          >
                            {displayTime}
                          </span>
                        </div>
                      </div>

                      {msg.reactions && msg.reactions.length > 0 && onToggleReaction && (
                        <MessageReactionsRow
                          reactions={msg.reactions}
                          alignRight={isMe}
                          onToggleReaction={(emoji) =>
                            onToggleReaction(activeThread.id, msg.id, emoji)
                          }
                          className={!isMe ? 'ml-8' : ''}
                        />
                      )}

                      {isFailed && (
                        <div
                          className="mt-1 px-1 flex items-center gap-2 text-[11px] font-medium"
                          aria-live="polite"
                        >
                          <span className="inline-flex items-center gap-1 text-red-500">
                            <AlertCircle size={12} />
                            <span>{msg.errorText || 'Not sent'}</span>
                          </span>
                          {onRetryMessage && (
                            <button
                              type="button"
                              onClick={() => onRetryMessage(activeThread.id, msg.id)}
                              className="inline-flex items-center gap-1 underline underline-offset-2 hover:opacity-80 cursor-pointer"
                              style={{ color: 'var(--studio-ink)' }}
                            >
                              <RotateCcw size={11} />
                              <span>Retry</span>
                            </button>
                          )}
                          {onRemoveFailedMessage && (
                            <button
                              type="button"
                              onClick={() => onRemoveFailedMessage(activeThread.id, msg.id)}
                              className="hover:opacity-80 cursor-pointer"
                              style={{ color: 'var(--studio-ink-muted)' }}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      )}

                      {showSeenBelow && (
                        <div
                          className="mt-1 px-1 flex items-center gap-1 text-[11px] font-medium animate-receipt-enter"
                          style={{ color: 'var(--studio-ink-muted)' }}
                          aria-live="polite"
                        >
                          {msg.seenByPeer ? (
                            <>
                              <CheckCheck size={12} style={{ color: 'var(--studio-accent)' }} />
                              <span>
                                {displaySeenAt ? `Seen · ${displaySeenAt}` : 'Seen'}
                              </span>
                            </>
                          ) : msg.deliveryStatus === 'sending' ? (
                            <>
                              <Loader2 size={11} className="animate-spin" />
                              <span>Sending…</span>
                            </>
                          ) : (
                            <>
                              <Check size={12} />
                              <span>Sent</span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            </div>
          </div>

          <div className="shrink-0">
            <InstagramTypingBubble partner={partner} typingUsers={typingUsers} />
          </div>

          {/* IG-style Pill Composer */}
          <form
            onSubmit={handleSubmit}
            className="relative px-3 sm:px-4 py-3 border-t space-y-2 shrink-0"
            style={{ borderColor: 'var(--studio-border)' }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />

            {pickerOpen && (
              <div className="absolute bottom-full left-4 right-4 sm:right-auto sm:w-[348px] mb-2 z-20">
                <StickerPicker
                  compact
                  selectedUrl={selectedSticker}
                  onClose={() => setPickerOpen(false)}
                  onSelect={(s) => {
                    setSelectedSticker(s.url);
                    setPickerOpen(false);
                  }}
                />
              </div>
            )}

            {songSearchOpen && (
              <div className="absolute bottom-full left-4 right-4 sm:right-auto mb-2 z-20">
                <SpotifySongSearchPopover
                  open={songSearchOpen}
                  initialQuery={songInitialQuery}
                  isLiveSession={isLiveSession}
                  onClose={() => setSongSearchOpen(false)}
                  onSelectTrack={handleSendSong}
                />
              </div>
            )}

            {gamePickerOpen && (
              <div className="absolute bottom-full left-4 right-4 sm:right-auto mb-2 z-20">
                <ChatGamePickerPopover
                  open={gamePickerOpen}
                  onClose={() => setGamePickerOpen(false)}
                  onStartTurnGame={handleStartTurnGame}
                />
              </div>
            )}

            {watchInviteOpen && (
              <div className="absolute bottom-full left-4 right-4 sm:right-auto mb-2 z-20">
                <WatchPartyInvitePopover
                  open={watchInviteOpen}
                  parties={watchParties}
                  participantsByRoom={watchParticipantsByRoom}
                  onClose={() => setWatchInviteOpen(false)}
                  onSelectParty={handleSendWatchInvite}
                  onOpenWatchTogether={onOpenWatchTogether}
                />
              </div>
            )}

            {mentionCandidates.length > 0 &&
              !pickerOpen &&
              !songSearchOpen &&
              !gamePickerOpen &&
              !watchInviteOpen && (
                <div className="absolute bottom-full left-4 right-4 sm:right-auto mb-2 z-20">
                  <MentionAutocompletePopover
                    candidates={mentionCandidates}
                    selectedIndex={mentionIndex}
                    onSelect={insertMention}
                  />
                </div>
              )}

            {replyTo && (
              <ChatReplyComposerBar
                replyTo={replyTo}
                onCancel={() => setReplyTo(null)}
              />
            )}

            {(selectedSticker || stagedImageUrl || uploadingImage) && (
              <div className="flex flex-wrap items-center gap-2">
                {uploadingImage && (
                  <div
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-mono-tabular"
                    style={{
                      backgroundColor: 'var(--studio-surface-muted)',
                      borderColor: 'var(--studio-border)',
                    }}
                  >
                    <Loader2 size={14} className="animate-spin" />
                    <span>Uploading image…</span>
                  </div>
                )}

                {stagedImageUrl && (
                  <div
                    className="relative inline-flex rounded-xl border overflow-hidden"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    <img
                      src={stagedImageUrl}
                      alt="Staged upload"
                      className="h-14 w-auto object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setStagedImageUrl(undefined)}
                      aria-label="Remove attached image"
                      className="absolute top-1 right-1 p-0.5 rounded-full bg-black/65 text-white hover:bg-black/85 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </div>
                )}

                {selectedSticker && (
                  <div
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--studio-sticker-bg)',
                      borderColor: 'var(--studio-border)',
                    }}
                  >
                    <img
                      src={selectedSticker}
                      alt="Selected sticker"
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => setSelectedSticker(undefined)}
                      aria-label="Remove attached sticker"
                      className="p-0.5 text-[#181715]/70 hover:text-[#181715] cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}
              </div>
            )}

            <div
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl border border-b-[3px] focus-within:border-[var(--studio-accent)] transition-colors"
              style={{
                backgroundColor: 'var(--studio-surface-muted)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setPickerOpen((o) => !o);
                  setSongSearchOpen(false);
                  setGamePickerOpen(false);
                }}
                aria-label="Open direct message sticker picker"
                title="Cat stickers"
                className="p-1.5 rounded-full hover:opacity-75 cursor-pointer shrink-0"
              >
                <SmilePlus size={17} />
              </button>

              <input
                ref={textInputRef}
                type="text"
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                onPaste={handlePaste}
                placeholder={`Message @${partner.handle}...`}
                aria-label={`Message ${partner.name}`}
                className="flex-1 min-w-0 px-2 py-1 text-sm bg-transparent focus:outline-none"
              />

              <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Attach image"
                  title="Attach image"
                  className="p-1.5 rounded-full hover:opacity-75 cursor-pointer shrink-0"
                >
                  <ImagePlus size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSongInitialQuery('');
                    setSongSearchOpen((v) => !v);
                    setPickerOpen(false);
                    setGamePickerOpen(false);
                  }}
                  aria-label="Search Spotify song"
                  title="Share Spotify song (/song)"
                  className="p-1.5 rounded-full hover:opacity-75 cursor-pointer shrink-0"
                >
                  <Music size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGamePickerOpen((v) => !v);
                    setPickerOpen(false);
                    setSongSearchOpen(false);
                    setWatchInviteOpen(false);
                  }}
                  aria-label="Open 1v1 DM games"
                  title="1v1 Games (/game)"
                  className="p-1.5 rounded-full hover:opacity-75 cursor-pointer shrink-0"
                >
                  <Gamepad2 size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWatchInviteOpen((v) => !v);
                    setPickerOpen(false);
                    setSongSearchOpen(false);
                    setGamePickerOpen(false);
                  }}
                  aria-label="Share Watch Party invite"
                  title="Share Watch Party invite (/watch)"
                  className="p-1.5 rounded-full hover:opacity-75 cursor-pointer shrink-0"
                >
                  <Tv size={16} />
                </button>

                <button
                  type="submit"
                  disabled={
                    uploadingImage ||
                    (!draft.trim() && !selectedSticker && !stagedImageUrl)
                  }
                  aria-label="Send direct message"
                  className="ml-0.5 sm:ml-1 px-3 sm:px-3.5 py-1.5 rounded-xl border border-b-[2px] text-xs font-semibold inline-flex items-center gap-1 transition-[transform,opacity] duration-100 cursor-pointer active:translate-y-[1px] active:border-b disabled:opacity-40 disabled:active:translate-y-0 shrink-0"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    borderColor: 'color-mix(in srgb, var(--studio-accent) 74%, black)',
                    color: 'var(--studio-accent-ink)',
                  }}
                >
                  <Send size={13} />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      ) : (
        <div className="md:col-span-8 flex items-center justify-center p-10 text-sm opacity-70 min-h-0 overflow-hidden">
          Select a conversation to begin messaging.
        </div>
      )}

      <ChatImageLightbox imageUrl={lightboxUrl} onClose={() => setLightboxUrl(null)} />
    </div>
  );
}
