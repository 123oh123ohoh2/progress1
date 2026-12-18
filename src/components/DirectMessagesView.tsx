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
  Check,
  CheckCheck,
  Gamepad2,
  ImagePlus,
  Loader2,
  Music,
  Phone,
  Radio,
  Reply,
  Search,
  Send,
  SmilePlus,
  SquarePen,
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
import {
  formatClockTime,
  formatInstagramLastActive,
  getActiveMentionQuery,
  normalizeRobloxPresence,
} from '../utils/backendAdapter';
import { playListenTogetherSound } from '../utils/soundEffects';
import type {
  ChatGameData,
  ChatReplyRef,
  ChatSendPayload,
  ChatSongData,
  DirectThread,
  MakerProfile,
  SoloGameId,
} from '../types/studio';
import { ChatGamePickerPopover, SoloGameModal } from './ChatGamesModal';
import {
  ChatGameCard,
  ChatImageAttachment,
  ChatImageLightbox,
  ChatReplyComposerBar,
  ChatReplyQuote,
  ChatRichMessageText,
  ChatSongCard,
  InstagramTypingBubble,
  MentionAutocompletePopover,
  SpotifySongSearchPopover,
  resizeChatImageToDataUrl,
} from './ChatMessageMedia';
import { MakerAvatar } from './MakerAvatar';
import { DmListenBanner } from './SpotifyNowPlayingCard';
import { StickerPicker } from './StickerPicker';

interface DirectMessagesViewProps {
  threads: DirectThread[];
  activeThreadId: string;
  currentUserId?: string;
  currentUserHandle?: string;
  currentUserBackendId?: string;
  currentUserSpotifyConnected?: boolean;
  isLiveSession?: boolean;
  typingUsers?: string[];
  makersById: Record<string, MakerProfile>;
  onSelectThread: (threadId: string) => void;
  onStartThreadWithMaker?: (makerId: string) => void;
  onSendMessage: (threadId: string, payload: ChatSendPayload) => void;
  onTyping?: (threadId: string, isTyping?: boolean) => void;
  onOpenMaker: (makerId: string) => void;
  onToast?: (msg: string) => void;
}

const GAME_CACHE_TTL = 30_000;

export function DirectMessagesView({
  threads,
  activeThreadId,
  currentUserId = 'me',
  currentUserHandle,
  currentUserBackendId,
  currentUserSpotifyConnected = false,
  isLiveSession = false,
  typingUsers = [],
  makersById,
  onSelectThread,
  onStartThreadWithMaker,
  onSendMessage,
  onTyping,
  onOpenMaker,
  onToast,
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
  const [activeSoloGame, setActiveSoloGame] = useState<SoloGameId | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [mentionIndex, setMentionIndex] = useState(0);

  const [partnerTrack, setPartnerTrack] = useState<SpotifyNowPlayingTrack | null>(null);
  const [partnerSession, setPartnerSession] = useState<ListenSession | null>(null);
  const [myHostSession, setMyHostSession] = useState<ListenSession | null>(null);
  const [robloxPresence, setRobloxPresence] = useState<RobloxPresenceResponse | null>(null);
  const [steamNP, setSteamNP] = useState<SteamNowPlayingResponse | null>(null);
  const [listenBusy, setListenBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const messageLogRef = useRef<HTMLDivElement | null>(null);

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

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? threads[0];
  const partner = activeThread ? makersById[activeThread.participantId] : undefined;
  const partnerHandle = partner?.handle || activeThread?.participantId || '';
  const meDisplayHandle =
    currentUserHandle || makersById[currentUserId]?.handle || 'you';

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
      const person = makersById[thread.participantId];
      if (!person) return false;
      const lastMsg = thread.messages[thread.messages.length - 1];
      return (
        person.name.toLowerCase().includes(q) ||
        person.handle.toLowerCase().includes(q) ||
        (lastMsg?.text || '').toLowerCase().includes(q)
      );
    });
  }, [threads, threadSearch, makersById]);

  const otherMakersForNewChat = useMemo(() => {
    return Object.values(makersById).filter(
      (m) => m.id !== currentUserId && m.handle !== meDisplayHandle
    );
  }, [makersById, currentUserId, meDisplayHandle]);

  useEffect(() => {
    setReplyTo(null);
  }, [activeThread?.id]);

  const lastScrolledThreadRef = useRef<string>('');
  useEffect(() => {
    const el = messageLogRef.current;
    if (!el || !activeThread) return;
    if (lastScrolledThreadRef.current !== activeThread.id) {
      lastScrolledThreadRef.current = activeThread.id;
      el.scrollTop = el.scrollHeight;
      return;
    }
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [activeThread?.id, activeThread?.messages.length, typingUsers.length]);

  useEffect(() => {
    setPartnerTrack(null);
    setPartnerSession(null);
    setRobloxPresence(null);
    setSteamNP(null);

    if (!isLiveSession || !partnerHandle) return;
    let cancelled = false;
    let resolvedPeerId = partner?.backendId || '';

    const pollPresence = async () => {
      const [sessions, lookedUpUser] = await Promise.all([
        fetchListenSessions().catch(() => []),
        !resolvedPeerId
          ? fetchUserByIdOrUsername(partnerHandle).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (cancelled) return;

      if (!resolvedPeerId && lookedUpUser?.id) {
        resolvedPeerId = lookedUpUser.id;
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
  }, [isLiveSession, partnerHandle, partner?.backendId, currentUserId]);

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
  };

  const handleSync = async (sessionId: string) => {
    if (!currentUserBackendId) return;
    setListenBusy(true);
    const sync = await syncMeToListenSession(sessionId, currentUserBackendId);
    setListenBusy(false);
    onToast?.(sync.synced ? 'Synced!' : sync.reason || "Couldn't sync.");
  };

  const handleLeave = async (sessionId: string) => {
    if (!currentUserBackendId) return;
    setListenBusy(true);
    await leaveListenSession(sessionId, currentUserBackendId);
    setListenBusy(false);
    const sessions = await fetchListenSessions().catch(() => []);
    setPartnerSession(sessions.find((s) => s.id === sessionId) ?? null);
  };

  const handleEndSession = async (sessionId: string) => {
    if (!currentUserBackendId) return;
    setListenBusy(true);
    await endListenSession(sessionId, currentUserBackendId);
    setListenBusy(false);
    setMyHostSession(null);
    setPartnerSession(null);
    onToast?.('Ended listening session.');
  };

  const handleToggleMySession = async () => {
    if (!currentUserBackendId) return;
    setListenBusy(true);
    if (myHostSession) {
      await endListenSession(myHostSession.id, currentUserBackendId);
      setMyHostSession(null);
      onToast?.('Ended listening session.');
    } else {
      const created = await createListenSession(currentUserBackendId);
      if (created) {
        setMyHostSession(created);
        playListenTogetherSound();
        onToast?.('Listen Together session started!');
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
      }
    } else if (val === '/game') {
      setDraft('');
      setGamePickerOpen(true);
      setPickerOpen(false);
      setSongSearchOpen(false);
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
  };

  const handleSendGame = (gameData: ChatGameData) => {
    if (!activeThread) return;
    onSendMessage(activeThread.id, {
      text: `🎮 ${gameData.prompt}`,
      gameData,
    });
    setGamePickerOpen(false);
  };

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

  const partnerActiveLabel = formatInstagramLastActive(partner);
  const meLower = currentUserId.toLowerCase();
  const meHandleLower = meDisplayHandle.toLowerCase();
  const isOutgoingMsg = (senderId: string) => {
    const s = senderId.toLowerCase();
    return s === meLower || s === meHandleLower;
  };
  const threadMessages = activeThread?.messages ?? [];
  let lastOutgoingIdx = -1;
  let lastSeenOutgoingIdx = -1;
  for (let i = 0; i < threadMessages.length; i++) {
    if (isOutgoingMsg(threadMessages[i].senderId)) {
      lastOutgoingIdx = i;
      if (threadMessages[i].seenByPeer) {
        lastSeenOutgoingIdx = i;
      }
    }
  }
  const latestMsgIsOutgoing =
    threadMessages.length > 0 &&
    isOutgoingMsg(threadMessages[threadMessages.length - 1].senderId);

  return (
    <div
      className="rounded-2xl border overflow-hidden grid grid-cols-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)] min-h-[580px] md:h-[calc(100vh-7rem)]"
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
      }}
    >
      {/* Left Instagram Direct Inbox */}
      <aside
        className="md:col-span-4 border-b md:border-b-0 md:border-r flex flex-col min-w-0 min-h-0 max-h-64 md:max-h-none"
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
        <div className="flex-1 overflow-y-auto studio-scrollbar px-2 pb-3 space-y-0.5">
          {filteredThreads.length === 0 ? (
            <p
              className="px-3 py-6 text-xs text-center"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              No matching conversations.
            </p>
          ) : (
            filteredThreads.map((thread) => {
              const person = makersById[thread.participantId];
              if (!person) return null;
              const isActive = thread.id === activeThread?.id;
              const lastMsg = thread.messages[thread.messages.length - 1];
              const isUnread = thread.unreadCount > 0;
              const previewText = lastMsg
                ? `${lastMsg.senderId === currentUserId ? 'You: ' : ''}${
                    lastMsg.text ||
                    (lastMsg.songData
                      ? `Shared ${lastMsg.songData.name}`
                      : lastMsg.imageUrl
                      ? 'Sent a photo'
                      : lastMsg.stickerUrl
                      ? 'Sent a sticker'
                      : 'Message')
                  }`
                : 'Start a conversation';

              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => onSelectThread(thread.id)}
                  className="w-full px-3 py-2.5 rounded-2xl text-left flex items-center gap-3 studio-smooth cursor-pointer"
                  style={{
                    backgroundColor: isActive
                      ? 'var(--studio-surface-muted)'
                      : 'transparent',
                  }}
                >
                  <MakerAvatar
                    maker={person}
                    size="lg"
                    showOnlineDot
                    dotBorderColor={
                      isActive ? 'var(--studio-surface-muted)' : 'var(--studio-surface)'
                    }
                  />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm truncate ${
                          isUnread ? 'font-bold' : 'font-semibold'
                        }`}
                      >
                        {person.name}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p
                        className={`text-xs truncate ${isUnread ? 'font-semibold' : ''}`}
                        style={{
                          color: isUnread
                            ? 'var(--studio-ink)'
                            : 'var(--studio-ink-muted)',
                        }}
                      >
                        {previewText}
                      </p>

                      {isUnread && (
                        <span
                          aria-label={`${thread.unreadCount} unread messages`}
                          className="w-2.5 h-2.5 rounded-full shrink-0"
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
          className="md:col-span-8 flex flex-col min-w-0 min-h-0 h-full relative"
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
                <div className="font-display text-sm font-bold truncate flex items-center gap-1.5">
                  <span className="truncate">{partner.name}</span>
                  <span
                    className="text-xs font-mono-tabular font-normal shrink-0"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    @{partner.handle}
                  </span>
                </div>
                {partnerTrack?.isPlaying && partnerTrack.trackName ? (
                  <div className="text-xs truncate flex items-center gap-1 text-[#1DB954] font-medium">
                    <Music size={11} className="shrink-0" />
                    <span className="truncate">
                      Listening to <strong className="font-semibold">{partnerTrack.trackName}</strong>
                    </span>
                  </div>
                ) : partner.listeningActivity?.isPlaying ? (
                  <div className="text-xs truncate flex items-center gap-1 text-[#1DB954] font-medium">
                    <Music size={11} className="shrink-0" />
                    <span className="truncate">
                      Listening to <strong className="font-semibold">{partner.listeningActivity.trackName}</strong>
                    </span>
                  </div>
                ) : (
                  <div
                    className="text-xs truncate flex items-center gap-1.5"
                    style={{
                      color: partner.online
                        ? 'var(--studio-online)'
                        : 'var(--studio-ink-muted)',
                    }}
                  >
                    <span>{partnerActiveLabel}</span>
                  </div>
                )}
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

              <button
                type="button"
                onClick={() => onToast?.('Voice & video calling coming soon!')}
                aria-label="Voice call (coming soon)"
                title="Voice & video calling coming soon"
                className="p-2 rounded-full border cursor-pointer studio-smooth hover:opacity-80"
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundColor: 'var(--studio-surface-muted)',
                  color: 'var(--studio-ink)',
                }}
              >
                <Phone size={15} />
              </button>
            </div>
          </header>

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
            className="flex-1 min-h-[260px] md:min-h-0 overflow-y-auto studio-scrollbar p-4 sm:p-5 flex flex-col"
          >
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
                className="mt-2 px-3 py-1 rounded-full border text-xs font-semibold cursor-pointer studio-smooth hover:opacity-85"
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundColor: 'var(--studio-surface-muted)',
                }}
              >
                View profile
              </button>
            </div>

            {threadMessages.length === 0 ? (
              <p
                className="text-sm text-center py-6"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                Say hello to {partner.name} to start your direct thread.
              </p>
            ) : (
              <div className="flex flex-col">
                {threadMessages.map((msg, idx) => {
                  const isMe = isOutgoingMsg(msg.senderId);
                  const prevMsg = threadMessages[idx - 1];
                  const nextMsg = threadMessages[idx + 1];
                  const prevSameSender = prevMsg?.senderId === msg.senderId;
                  const nextSameSender = nextMsg?.senderId === msg.senderId;
                  const senderHandle =
                    makersById[msg.senderId]?.handle || msg.senderId;
                  const isHighlighted = highlightedMsgId === msg.id;
                  const displayTime = formatClockTime(msg.createdAt);
                  const displaySeenAt = msg.seenAt ? formatClockTime(msg.seenAt) : '';

                  const showSeenBelow =
                    isMe &&
                    ((idx === lastSeenOutgoingIdx && msg.seenByPeer) ||
                      (idx === lastOutgoingIdx && latestMsgIsOutgoing && !msg.seenByPeer));

                  const bubbleRoundClass = isMe
                    ? `rounded-[20px] ${
                        prevSameSender ? 'rounded-tr-[6px]' : ''
                      } ${nextSameSender || msg.imageUrl || msg.stickerUrl ? 'rounded-br-[6px]' : ''}`
                    : `rounded-[20px] ${
                        prevSameSender ? 'rounded-tl-[6px]' : ''
                      } ${nextSameSender || msg.imageUrl || msg.stickerUrl ? 'rounded-bl-[6px]' : ''}`;

                  return (
                    <div
                      key={msg.id}
                      data-msg-id={msg.id}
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
                          className={`min-w-0 flex flex-col gap-1 ${
                            isMe ? 'items-end' : 'items-start'
                          }`}
                        >
                          {msg.songData ? (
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
                                className={`px-3.5 py-2 text-sm leading-relaxed ${bubbleRoundClass}`}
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
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTo({
                                id: msg.id,
                                author: senderHandle,
                                body:
                                  msg.text ||
                                  msg.songData?.name ||
                                  (msg.imageUrl ? 'Image attachment' : ''),
                              });
                              textInputRef.current?.focus();
                            }}
                            aria-label={`Reply to message from ${senderHandle}`}
                            className="opacity-70 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 p-1.5 rounded-full cursor-pointer studio-smooth shrink-0"
                            style={{
                              color: 'var(--studio-ink-muted)',
                              backgroundColor: 'var(--studio-surface-muted)',
                            }}
                          >
                            <Reply size={12} />
                          </button>
                        </div>
                      </div>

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
                  onSendChatGame={handleSendGame}
                  onOpenSoloGame={(id) => setActiveSoloGame(id)}
                />
              </div>
            )}

            {mentionCandidates.length > 0 &&
              !pickerOpen &&
              !songSearchOpen &&
              !gamePickerOpen && (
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
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border"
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

              <div className="flex items-center gap-1 shrink-0">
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
                  }}
                  aria-label="Open chat mini-games"
                  title="Mini-games (/game)"
                  className="p-1.5 rounded-full hover:opacity-75 cursor-pointer shrink-0"
                >
                  <Gamepad2 size={16} />
                </button>

                <button
                  type="submit"
                  disabled={
                    uploadingImage ||
                    (!draft.trim() && !selectedSticker && !stagedImageUrl)
                  }
                  aria-label="Send direct message"
                  className="ml-1 px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 studio-smooth cursor-pointer disabled:opacity-40 shrink-0"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-ink)',
                  }}
                >
                  <Send size={13} />
                  <span>Send</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      ) : (
        <div className="md:col-span-8 flex items-center justify-center p-10 text-sm opacity-70">
          Select a conversation to begin messaging.
        </div>
      )}

      <SoloGameModal gameId={activeSoloGame} onClose={() => setActiveSoloGame(null)} />
      <ChatImageLightbox imageUrl={lightboxUrl} onClose={() => setLightboxUrl(null)} />
    </div>
  );
}
