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
  Gamepad2,
  Hash,
  ImagePlus,
  Loader2,
  MicOff,
  Music,
  Reply,
  RotateCcw,
  Send,
  SmilePlus,
  Tv,
  Volume2,
  X,
} from 'lucide-react';
import { uploadImageDataUrl } from '../services/progressApi';
import { useChatAutoScroll } from '../hooks/useChatAutoScroll';
import { formatClockTime, getActiveMentionQuery } from '../utils/backendAdapter';
import { VOICE_CHANNELS, normalizeCallHandle } from '../utils/callProtocol';
import type {
  ActiveCallState,
  CallParticipant,
  ChannelMessage,
  ChatChannel,
  ChatReplyRef,
  ChatSendPayload,
  ChatSongData,
  MakerProfile,
  SoloGameId,
  WatchInviteData,
  WatchParty,
} from '../types/studio';
import { CallStageView } from './CallStageView';
import { ChatGamePickerPopover, SoloGameModal } from './ChatGamesModal';
import {
  ChatGameCard,
  ChatImageAttachment,
  ChatImageLightbox,
  ChatReplyComposerBar,
  ChatReplyQuote,
  ChatRichMessageText,
  ChatSongCard,
  ChatTypingBar,
  ChatWatchInviteCard,
  MentionAutocompletePopover,
  SpotifySongSearchPopover,
  WatchPartyInvitePopover,
  resizeChatImageToDataUrl,
} from './ChatMessageMedia';
import { MakerAvatar } from './MakerAvatar';
import {
  MessageReactionPickerButton,
  MessageReactionsRow,
} from './MessageReactionsBar';
import { StickerPicker } from './StickerPicker';

interface ChannelsViewProps {
  channels: ChatChannel[];
  messages: ChannelMessage[];
  makersById: Record<string, MakerProfile>;
  currentUserId?: string;
  isLiveSession?: boolean;
  typingUsers?: string[];
  watchParties?: WatchParty[];
  watchParticipantsByRoom?: Record<string, { handle: string }[]>;
  onSelectChannel: (channelId: string) => void;
  onSendMessage: (channelId: string, payload: ChatSendPayload) => void;
  onRetryMessage?: (channelId: string, messageId: string) => void;
  onRemoveFailedMessage?: (channelId: string, messageId: string) => void;
  onTyping?: (channelId: string, isTyping?: boolean) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onOpenMaker: (makerId: string) => void;
  onJoinWatchParty?: (partyCode: string) => void;
  onOpenWatchTogether?: () => void;
  onToast?: (msg: string) => void;
  currentUser?: MakerProfile;
  activeCall?: ActiveCallState | null;
  callParticipantsById?: Record<string, CallParticipant[]>;
  callLocalStream?: MediaStream | null;
  callScreenStream?: MediaStream | null;
  callRemoteStreamsByHandle?: Record<string, MediaStream>;
  callRemoteScreenStreamsByHandle?: Record<string, MediaStream>;
  callSpeakingByHandle?: Record<string, boolean>;
  callDurationSec?: number;
  callVolume?: number;
  onChangeCallVolume?: (volume: number) => void;
  selectedVoiceChannelId?: string | null;
  onSelectVoiceChannel?: (channelId: string | null) => void;
  onJoinVoiceChannel?: (channelId: string) => void;
  onToggleCallMute?: () => void;
  onToggleCallDeafen?: () => void;
  onToggleCallCamera?: () => void;
  onToggleCallScreenShare?: () => void;
  onExpandCall?: () => void;
  onLeaveCall?: () => void;
}

export function ChannelsView({
  channels,
  messages,
  makersById,
  currentUserId,
  isLiveSession = false,
  typingUsers = [],
  watchParties = [],
  watchParticipantsByRoom = {},
  onSelectChannel,
  onSendMessage,
  onRetryMessage,
  onRemoveFailedMessage,
  onTyping,
  onToggleReaction,
  onOpenMaker,
  onJoinWatchParty,
  onOpenWatchTogether,
  onToast,
  currentUser,
  activeCall = null,
  callParticipantsById = {},
  callLocalStream = null,
  callScreenStream = null,
  callRemoteStreamsByHandle = {},
  callRemoteScreenStreamsByHandle = {},
  callSpeakingByHandle = {},
  callDurationSec = 0,
  callVolume = 1,
  onChangeCallVolume,
  selectedVoiceChannelId = null,
  onSelectVoiceChannel,
  onJoinVoiceChannel,
  onToggleCallMute,
  onToggleCallDeafen,
  onToggleCallCamera,
  onToggleCallScreenShare,
  onExpandCall,
  onLeaveCall,
}: ChannelsViewProps) {
  const [activeChannelId, setActiveChannelId] = useState(channels[0]?.id ?? 'global');
  const [localVoiceChannelId, setLocalVoiceChannelId] = useState<string | null>(null);
  const viewingVoiceId =
    onSelectVoiceChannel !== undefined ? selectedVoiceChannelId : localVoiceChannelId;
  const setViewingVoiceId = (id: string | null) => {
    if (onSelectVoiceChannel) onSelectVoiceChannel(id);
    else setLocalVoiceChannelId(id);
  };
  const [draft, setDraft] = useState('');
  const [codeDraft, setCodeDraft] = useState('');
  const [showCodeInput, setShowCodeInput] = useState(false);
  const [selectedSticker, setSelectedSticker] = useState<string | undefined>(undefined);
  const [stagedImageUrl, setStagedImageUrl] = useState<string | undefined>(undefined);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatReplyRef | null>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [songSearchOpen, setSongSearchOpen] = useState(false);
  const [songInitialQuery, setSongInitialQuery] = useState('');
  const [gamePickerOpen, setGamePickerOpen] = useState(false);
  const [watchInviteOpen, setWatchInviteOpen] = useState(false);
  const [activeSoloGame, setActiveSoloGame] = useState<SoloGameId | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [mentionIndex, setMentionIndex] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);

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

  const activeChannel =
    channels.find((c) => c.id === activeChannelId) ??
    channels[0] ?? {
      id: 'global',
      slug: 'global',
      topic: 'Studio global channel',
      unreadCount: 0,
    };
  const channelMessages = messages.filter((m) => m.channelId === activeChannel.id);
  const lastChannelMsg = channelMessages[channelMessages.length - 1];
  const lastChannelMsgAuthorHandle = lastChannelMsg
    ? makersById[lastChannelMsg.authorId]?.handle ?? lastChannelMsg.authorId
    : '';
  const lastChannelMsgIsOutgoing = Boolean(
    currentUserId &&
      lastChannelMsg &&
      (lastChannelMsg.authorId === currentUserId ||
        lastChannelMsgAuthorHandle.toLowerCase() === currentUserId.toLowerCase())
  );
  const channelScrollContentKey = [
    channelMessages.length,
    lastChannelMsg?.id ?? '',
    lastChannelMsg?.deliveryStatus ?? '',
    lastChannelMsg?.reactions?.length ?? 0,
    typingUsers.length,
  ].join('|');

  const {
    scrollRef: messageLogRef,
    contentRef: messageContentRef,
    handleScroll: handleMessageScroll,
    forceScrollToBottom,
  } = useChatAutoScroll({
    scopeKey: activeChannel.id,
    contentKey: channelScrollContentKey,
    lastMessageIsOutgoing: lastChannelMsgIsOutgoing,
  });

  const handleSelect = (id: string) => {
    if (id !== activeChannel.id && draft.trim().length > 0) {
      onTyping?.(activeChannel.id, false);
    }
    setActiveChannelId(id);
    setReplyTo(null);
    onSelectChannel(id);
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
    onTyping?.(activeChannel.id, val.trim().length > 0);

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
    const nextDraft = `${before}@${maker.handle} ${after}`;
    setDraft(nextDraft);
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
    const trimmed = draft.trim();
    if (!trimmed && !selectedSticker && !stagedImageUrl) return;
    onSendMessage(activeChannel.id, {
      text: trimmed,
      codeSnippet: codeDraft.trim() ? codeDraft.trim() : undefined,
      stickerUrl: selectedSticker,
      imageUrl: stagedImageUrl,
      replyTo,
    });
    setDraft('');
    onTyping?.(activeChannel.id, false);
    setCodeDraft('');
    setSelectedSticker(undefined);
    setStagedImageUrl(undefined);
    setReplyTo(null);
    setShowCodeInput(false);
    closeAllPopovers();
    forceScrollToBottom();
  };

  const handleSendSong = (songData: ChatSongData) => {
    onSendMessage(activeChannel.id, {
      text: `🎵 ${songData.name} — ${songData.artists}`,
      songData,
      replyTo,
    });
    if (draft.startsWith('/song')) setDraft('');
    setReplyTo(null);
    setSongSearchOpen(false);
    forceScrollToBottom();
  };

  const handleSendWatchInvite = (watchInvite: WatchInviteData) => {
    onSendMessage(activeChannel.id, {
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

  return (
    <div
      className="rounded-2xl border overflow-hidden grid grid-cols-1 grid-rows-[auto_minmax(0,1fr)] h-[calc(100dvh-5.5rem)] sm:h-[calc(100dvh-6.5rem)] md:grid-cols-12 md:grid-rows-[minmax(0,1fr)] md:h-[calc(100dvh-7rem)] w-full max-w-full min-w-0"
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
      }}
    >
      {/* Channel List Column */}
      <aside
        className="md:col-span-4 lg:col-span-3 border-b md:border-b-0 md:border-r p-3 space-y-1 min-w-0 min-h-0 max-h-[24dvh] md:max-h-none overflow-y-auto overflow-x-hidden overscroll-x-none studio-scrollbar"
        style={{
          borderColor: 'var(--studio-border)',
          backgroundColor: 'var(--studio-surface-muted)',
        }}
      >
        <div
          className="px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wider"
          style={{ color: 'var(--studio-ink-muted)' }}
        >
          Channels
        </div>
        {channels.map((ch) => {
          const active = !viewingVoiceId && ch.id === activeChannel.id;
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                setViewingVoiceId(null);
                handleSelect(ch.id);
              }}
              className="w-full px-3 py-2 rounded-xl border border-b-[2px] text-left text-sm flex items-center justify-between gap-2 transition-[transform,background-color,border-color] duration-100 active:translate-y-[1px] cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--studio-surface)' : 'transparent',
                borderColor: active ? 'var(--studio-border)' : 'transparent',
                borderBottomColor: active
                  ? 'color-mix(in srgb, var(--studio-ink) 16%, var(--studio-border))'
                  : 'transparent',
                color: active ? 'var(--studio-ink)' : 'var(--studio-ink-muted)',
                fontWeight: active ? 600 : 500,
              }}
            >
              <span className="inline-flex items-center gap-2 min-w-0 truncate">
                <Hash size={14} className="shrink-0 opacity-70" />
                <span className="truncate">{ch.slug}</span>
              </span>
              {ch.unreadCount > 0 && (
                <span
                  className="font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded-md"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-ink)',
                  }}
                >
                  {ch.unreadCount}
                </span>
              )}
            </button>
          );
        })}

        {/* Voice Channels */}
        <div
          className="pt-3 mt-2 border-t px-2.5 py-1.5 text-xs font-medium"
          style={{
            borderColor: 'var(--studio-border)',
            color: 'var(--studio-ink-muted)',
          }}
        >
          Voice channels
        </div>
        {VOICE_CHANNELS.map((vc) => {
          const roomMembers = callParticipantsById[vc.id] || [];
          const isJoined = activeCall?.callId === vc.id;
          const isViewing = viewingVoiceId === vc.id;
          return (
            <div key={vc.id} className="space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  setViewingVoiceId(vc.id);
                  if (!isJoined) {
                    onJoinVoiceChannel?.(vc.id);
                  }
                }}
                className="w-full px-3 py-2 rounded-xl border border-b-[2px] text-left text-sm flex items-center justify-between gap-2 transition-[transform,background-color,border-color] duration-100 active:translate-y-[1px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{
                  backgroundColor: isViewing
                    ? 'var(--studio-surface)'
                    : isJoined
                    ? 'color-mix(in srgb, var(--studio-online) 11%, transparent)'
                    : 'transparent',
                  borderColor: isViewing
                    ? 'var(--studio-border)'
                    : isJoined
                    ? 'color-mix(in srgb, var(--studio-online) 28%, transparent)'
                    : 'transparent',
                  borderBottomColor: isViewing
                    ? 'color-mix(in srgb, var(--studio-ink) 16%, var(--studio-border))'
                    : isJoined
                    ? 'color-mix(in srgb, var(--studio-online) 40%, transparent)'
                    : 'transparent',
                  color: isJoined
                    ? 'var(--studio-online)'
                    : isViewing
                    ? 'var(--studio-ink)'
                    : 'var(--studio-ink-muted)',
                  fontWeight: isViewing || isJoined ? 600 : 500,
                  outlineColor: 'var(--studio-accent)',
                }}
              >
                <span className="inline-flex items-center gap-2 min-w-0 truncate">
                  <Volume2 size={14} className="shrink-0 opacity-80" />
                  <span className="truncate">{vc.name}</span>
                </span>
                {roomMembers.length > 0 && (
                  <span className="font-mono-tabular text-[11px] opacity-75 shrink-0">
                    {roomMembers.length}
                  </span>
                )}
              </button>

              {roomMembers.length > 0 && (
                <div className="pl-7 pr-2 pb-1 space-y-1">
                  {roomMembers.map((member) => {
                    const handleKey = normalizeCallHandle(member.handle);
                    const isSpeaking = Boolean(callSpeakingByHandle[handleKey] && !member.muted);
                    const maker =
                      makersById[member.id] ||
                      Object.values(makersById).find(
                        (m) => normalizeCallHandle(m.handle) === handleKey
                      );
                    return (
                      <div
                        key={handleKey}
                        className="flex items-center justify-between gap-2 text-xs py-0.5"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <div
                            className="rounded-full p-[1.5px] shrink-0 transition-[background-color] duration-150"
                            style={{
                              backgroundColor: isSpeaking ? 'var(--studio-online)' : 'transparent',
                            }}
                          >
                            <MakerAvatar
                              maker={
                                maker ?? {
                                  id: member.id,
                                  name: member.name,
                                  handle: member.handle,
                                  avatarColor: '#666159',
                                  avatarInitials: member.name.slice(0, 2).toUpperCase(),
                                  role: '',
                                  bio: '',
                                  streakDays: 0,
                                  online: true,
                                  statusText: '',
                                  following: false,
                                }
                              }
                              size="xs"
                              showListeningRing={false}
                            />
                          </div>
                          <span
                            className="truncate"
                            style={{
                              color: isSpeaking ? 'var(--studio-ink)' : 'var(--studio-ink-muted)',
                            }}
                          >
                            {member.name}
                          </span>
                        </div>
                        {member.muted && <MicOff size={10} className="opacity-60 shrink-0" />}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </aside>

      {/* Active Channel Stream or Voice Channel Stage */}
      {viewingVoiceId ? (() => {
        const vcDef = VOICE_CHANNELS.find((v) => v.id === viewingVoiceId);
        const members = vcDef ? callParticipantsById[vcDef.id] || [] : [];
        if (vcDef && activeCall?.callId === vcDef.id) {
          return (
            <div className="md:col-span-8 lg:col-span-9 flex flex-col min-w-0 min-h-0 h-full overflow-hidden">
              <CallStageView
                call={activeCall}
                participants={members}
                currentUser={
                  currentUser ?? {
                    id: currentUserId || 'me',
                    name: 'You',
                    handle: currentUserId || 'me',
                    avatarColor: '#3b82f6',
                    avatarInitials: 'ME',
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
                variant="voice-panel"
                onToggleMute={() => onToggleCallMute?.()}
                onToggleDeafen={() => onToggleCallDeafen?.()}
                onToggleCamera={() => onToggleCallCamera?.()}
                onToggleScreenShare={() => onToggleCallScreenShare?.()}
                onToggleExpand={() => onExpandCall?.()}
                onLeave={() => {
                  onLeaveCall?.();
                  setViewingVoiceId(null);
                }}
              />
            </div>
          );
        }
        return (
          <div
            className="md:col-span-8 lg:col-span-9 flex flex-col items-center justify-center p-10 text-center"
            style={{
              backgroundColor: 'var(--studio-bg)',
              color: 'var(--studio-ink)',
            }}
          >
            <div
              className="w-14 h-14 rounded-2xl border flex items-center justify-center mb-5"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
                color: 'var(--studio-online)',
              }}
            >
              <Volume2 size={24} />
            </div>
            <h2 className="font-serif-editorial italic text-2xl font-semibold">
              {vcDef?.name || 'Voice Channel'}
            </h2>
            <p
              className="text-sm mt-1.5 max-w-xs"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              {vcDef?.topic}
            </p>
            <div
              className="text-xs font-mono-tabular mt-2"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              {members.length === 0 ? 'Empty right now' : `${members.length} inside`} ·{' '}
              {members.some((m) => m.screenSharing)
                ? 'Screen sharing live'
                : 'Voice, video & screen sharing'}
            </div>
            <button
              type="button"
              onClick={() => vcDef && onJoinVoiceChannel?.(vcDef.id)}
              className="mt-6 px-6 py-2.5 rounded-2xl border border-b-[3px] text-white text-sm font-semibold cursor-pointer transition-[transform,opacity] duration-100 hover:opacity-92 active:translate-y-[1px] active:border-b whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                backgroundColor: 'var(--studio-online)',
                borderColor: 'color-mix(in srgb, var(--studio-online) 76%, black)',
                outlineColor: 'var(--studio-online)',
              }}
            >
              Join Voice
            </button>
          </div>
        );
      })() : (
      <div
        className="md:col-span-8 lg:col-span-9 flex flex-col min-w-0 max-w-full min-h-0 h-full overflow-hidden relative"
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
              Drop image to share in #{activeChannel.slug}
            </span>
          </div>
        )}

        <header
          className="px-4 sm:px-5 py-3 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--studio-border)' }}
        >
          <div className="min-w-0">
            <div className="font-display text-base font-bold flex items-center gap-1.5">
              <Hash size={16} />
              <span>{activeChannel.slug}</span>
            </div>
            <p
              className="text-xs truncate mt-0.5"
              style={{ color: 'var(--studio-ink-muted)' }}
            >
              {activeChannel.topic}
            </p>
          </div>
          <span
            className="text-xs font-mono-tabular shrink-0"
            style={{ color: 'var(--studio-ink-muted)' }}
          >
            {channelMessages.length} posts
          </span>
        </header>

        {/* Messages */}
        <div
          ref={messageLogRef}
          onScroll={handleMessageScroll}
          className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden overscroll-x-none studio-scrollbar p-4 sm:p-5 flex flex-col"
        >
          <div ref={messageContentRef} className="flex flex-col min-w-0 w-full">
          {channelMessages.map((msg, idx) => {
            const author = makersById[msg.authorId];
            const authorHandle = author?.handle ?? msg.authorId;
            const isHighlighted = highlightedMsgId === msg.id;
            const isMe =
              Boolean(currentUserId) &&
              (msg.authorId === currentUserId ||
                authorHandle.toLowerCase() === currentUserId?.toLowerCase());
            const prevMsg = channelMessages[idx - 1];
            const nextMsg = channelMessages[idx + 1];
            const prevSameAuthor = prevMsg?.authorId === msg.authorId;
            const nextSameAuthor = nextMsg?.authorId === msg.authorId;
            const displayTime = formatClockTime(msg.createdAt);

            const bubbleRoundClass = isMe
              ? `rounded-[20px] ${
                  prevSameAuthor ? 'rounded-tr-[6px]' : ''
                } ${nextSameAuthor || msg.imageUrl || msg.stickerUrl ? 'rounded-br-[6px]' : ''}`
              : `rounded-[20px] ${
                  prevSameAuthor ? 'rounded-tl-[6px]' : ''
                } ${nextSameAuthor || msg.imageUrl || msg.stickerUrl ? 'rounded-bl-[6px]' : ''}`;

            return (
              <div
                key={msg.id}
                data-msg-id={msg.id}
                className={`group flex flex-col rounded-xl transition-colors ${
                  prevSameAuthor ? 'mt-[3px]' : idx === 0 ? 'mt-0' : 'mt-3.5'
                } ${isMe ? 'items-end' : 'items-start'}`}
                style={{
                  backgroundColor: isHighlighted
                    ? 'var(--studio-surface-muted)'
                    : 'transparent',
                }}
              >
                {!prevSameAuthor && (
                  <div
                    className={`flex items-baseline gap-2 mb-1 ${
                      isMe ? 'pr-1 flex-row-reverse' : 'pl-9'
                    }`}
                  >
                    {!isMe && (
                      <button
                        type="button"
                        onClick={() => onOpenMaker(authorHandle)}
                        className="text-xs font-semibold hover:underline cursor-pointer truncate"
                      >
                        {author?.name ?? msg.authorId}
                      </button>
                    )}
                    <span
                      className="text-[11px] font-mono-tabular shrink-0"
                      style={{ color: 'var(--studio-ink-muted)' }}
                    >
                      {!isMe && `@${authorHandle} · `}
                      {displayTime}
                    </span>
                  </div>
                )}

                <div
                  className={`flex items-end gap-2 max-w-[88%] sm:max-w-[78%] ${
                    isMe ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  {!isMe && (
                    <div className="w-7 shrink-0 flex items-end">
                      {!nextSameAuthor ? (
                        <button
                          type="button"
                          onClick={() => onOpenMaker(authorHandle)}
                          aria-label={`View ${author?.name ?? authorHandle} profile`}
                          className="shrink-0 cursor-pointer hover:opacity-85 studio-smooth"
                        >
                          <MakerAvatar
                            maker={author}
                            size="sm"
                            showListeningRing={false}
                          />
                        </button>
                      ) : null}
                    </div>
                  )}

                  <div
                    className={`min-w-0 flex flex-col gap-1 ${
                      isMe ? 'items-end' : 'items-start'
                    }`}
                  >
                    {msg.watchInvite ? (
                      <div>
                        {msg.replyTo && (
                          <div className="mb-1">
                            <ChatReplyQuote
                              replyTo={msg.replyTo}
                              onJump={jumpToMessage}
                              onOpenAuthor={onOpenMaker}
                            />
                          </div>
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
                          <div className="mb-1">
                            <ChatReplyQuote
                              replyTo={msg.replyTo}
                              onJump={jumpToMessage}
                              onOpenAuthor={onOpenMaker}
                            />
                          </div>
                        )}
                        <ChatSongCard song={msg.songData} />
                      </div>
                    ) : msg.gameData ? (
                      <div>
                        {msg.replyTo && (
                          <div className="mb-1">
                            <ChatReplyQuote
                              replyTo={msg.replyTo}
                              onJump={jumpToMessage}
                              onOpenAuthor={onOpenMaker}
                            />
                          </div>
                        )}
                        <ChatGameCard
                          messageId={msg.id}
                          game={msg.gameData}
                          onPromptReply={() => {
                            setReplyTo({
                              id: msg.id,
                              author: authorHandle,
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
                            msg.deliveryStatus === 'failed' ? 'opacity-80 ring-1 ring-red-500/50' : ''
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
                        alt="Attached cat sticker"
                        referrerPolicy="no-referrer"
                        className="w-28 h-28 object-contain sticker-outline-safe block"
                      />
                    )}

                    {msg.codeSnippet && (
                      <pre
                        className="p-3 rounded-2xl border text-xs font-mono-tabular whitespace-pre-wrap break-all overflow-hidden w-full max-w-full sm:max-w-[460px]"
                        style={{
                          backgroundColor: 'var(--studio-surface-muted)',
                          borderColor: 'var(--studio-border)',
                        }}
                      >
                        <code className="break-all">{msg.codeSnippet}</code>
                      </pre>
                    )}
                  </div>

                  <div className="flex items-center gap-1 self-center shrink-0">
                    {prevSameAuthor && (
                      <span
                        className="text-[10px] font-mono-tabular whitespace-nowrap opacity-0 group-hover:opacity-75 transition-opacity hidden sm:inline"
                        style={{ color: 'var(--studio-ink-muted)' }}
                      >
                        {displayTime}
                      </span>
                    )}
                    {msg.deliveryStatus !== 'sending' && msg.deliveryStatus !== 'failed' && (
                      <MessageReactionPickerButton
                        onSelectReaction={(emoji) => onToggleReaction(msg.id, emoji)}
                        className="opacity-70 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTo({
                          id: msg.id,
                          author: authorHandle,
                          body:
                            msg.text ||
                            msg.watchInvite?.partyTitle ||
                            msg.songData?.name ||
                            (msg.imageUrl ? 'Image attachment' : ''),
                        });
                        textInputRef.current?.focus();
                      }}
                      aria-label={`Reply to ${authorHandle}`}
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

                {msg.deliveryStatus === 'failed' && (
                  <div
                    className={`mt-1 flex items-center gap-2 text-[11px] font-medium ${
                      isMe ? 'pr-1 justify-end' : 'pl-9'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1 text-red-500">
                      <AlertCircle size={12} />
                      <span>{msg.errorText || 'Not sent'}</span>
                    </span>
                    {onRetryMessage && (
                      <button
                        type="button"
                        onClick={() => onRetryMessage(activeChannel.id, msg.id)}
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
                        onClick={() => onRemoveFailedMessage(activeChannel.id, msg.id)}
                        className="hover:opacity-80 cursor-pointer"
                        style={{ color: 'var(--studio-ink-muted)' }}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                )}

                {/* Reactions */}
                <MessageReactionsRow
                  reactions={msg.reactions}
                  onToggleReaction={(emoji) => onToggleReaction(msg.id, emoji)}
                  alignRight={isMe}
                  className={isMe ? 'pr-1' : 'pl-9'}
                />
              </div>
            );
          })}
          </div>
        </div>

        <div className="shrink-0">
          <ChatTypingBar typingUsers={typingUsers} />
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="relative p-3 sm:p-4 border-t space-y-2 shrink-0"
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
                onOpenSoloGame={(id) => setActiveSoloGame(id)}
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
            <ChatReplyComposerBar replyTo={replyTo} onCancel={() => setReplyTo(null)} />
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

          {showCodeInput && (
            <input
              type="text"
              value={codeDraft}
              onChange={(e) => setCodeDraft(e.target.value)}
              placeholder="Optional code or CSS snippet..."
              aria-label="Optional code snippet"
              className="w-full px-3 py-2 rounded-xl border text-xs font-mono-tabular bg-transparent focus:outline-none"
              style={{ borderColor: 'var(--studio-border)' }}
            />
          )}

          <div className="space-y-2">
            <div className="flex items-center gap-2 min-w-0">
              <input
                ref={textInputRef}
                type="text"
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                onPaste={handlePaste}
                placeholder={`Message #${activeChannel.slug} (/song, /watch, /game, @mention)...`}
                aria-label={`Message #${activeChannel.slug}`}
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-2xl border border-b-[2px] text-sm bg-transparent focus:outline-none focus:border-[var(--studio-accent)] transition-colors"
                style={{ borderColor: 'var(--studio-border)' }}
              />
              <button
                type="submit"
                disabled={uploadingImage || (!draft.trim() && !selectedSticker && !stagedImageUrl)}
                aria-label="Send channel message"
                className="px-4 py-2.5 rounded-2xl border border-b-[2px] text-xs font-semibold inline-flex items-center gap-1.5 transition-[transform,opacity] duration-100 cursor-pointer active:translate-y-[1px] active:border-b disabled:opacity-40 disabled:active:translate-y-0 shrink-0"
                style={{
                  backgroundColor: 'var(--studio-accent)',
                  borderColor: 'color-mix(in srgb, var(--studio-accent) 74%, black)',
                  color: 'var(--studio-accent-ink)',
                }}
              >
                <Send size={14} />
                <span>Send</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Attach image"
                  title="Attach image"
                  className="p-2 rounded-xl border border-b-[2px] transition-[transform,background-color] duration-100 active:translate-y-[1px] active:border-b cursor-pointer shrink-0"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor: stagedImageUrl ? 'var(--studio-surface-muted)' : 'transparent',
                  }}
                >
                  <ImagePlus size={15} />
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
                  className="p-2 rounded-xl border border-b-[2px] transition-[transform,background-color] duration-100 active:translate-y-[1px] active:border-b cursor-pointer shrink-0"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor: songSearchOpen ? 'var(--studio-surface-muted)' : 'transparent',
                  }}
                >
                  <Music size={15} />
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
                  className="p-2 rounded-xl border border-b-[2px] transition-[transform,background-color] duration-100 active:translate-y-[1px] active:border-b cursor-pointer shrink-0"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor: gamePickerOpen ? 'var(--studio-surface-muted)' : 'transparent',
                  }}
                >
                  <Gamepad2 size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPickerOpen((v) => !v);
                    setSongSearchOpen(false);
                    setGamePickerOpen(false);
                    setWatchInviteOpen(false);
                  }}
                  aria-label="Open channel sticker picker"
                  title="Cat stickers"
                  className="p-2 rounded-xl border border-b-[2px] transition-[transform,background-color] duration-100 active:translate-y-[1px] active:border-b cursor-pointer shrink-0"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor: pickerOpen ? 'var(--studio-surface-muted)' : 'transparent',
                  }}
                >
                  <SmilePlus size={15} />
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
                  className="p-2 rounded-xl border border-b-[2px] transition-[transform,background-color] duration-100 active:translate-y-[1px] active:border-b cursor-pointer shrink-0"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor: watchInviteOpen ? 'var(--studio-surface-muted)' : 'transparent',
                  }}
                >
                  <Tv size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowCodeInput((v) => !v)}
                  aria-label="Toggle code snippet input"
                  title="Code snippet"
                  className="px-2.5 py-1.5 rounded-xl border border-b-[2px] text-xs font-mono-tabular transition-[transform,background-color] duration-100 active:translate-y-[1px] active:border-b cursor-pointer shrink-0"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor: showCodeInput ? 'var(--studio-surface-muted)' : 'transparent',
                  }}
                >
                  {'</>'}
                </button>
              </div>

              <span
                className="hidden sm:inline text-[11px] font-mono-tabular"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                /song · /watch · /game · paste image
              </span>
            </div>
          </div>
        </form>
      </div>
      )}

      <SoloGameModal gameId={activeSoloGame} onClose={() => setActiveSoloGame(null)} />
      <ChatImageLightbox imageUrl={lightboxUrl} onClose={() => setLightboxUrl(null)} />
    </div>
  );
}
