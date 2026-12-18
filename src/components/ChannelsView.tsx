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
  Gamepad2,
  Hash,
  ImagePlus,
  Loader2,
  Music,
  Reply,
  Send,
  SmilePlus,
  X,
} from 'lucide-react';
import { uploadImageDataUrl } from '../services/progressApi';
import { formatClockTime, getActiveMentionQuery } from '../utils/backendAdapter';
import type {
  ChannelMessage,
  ChatChannel,
  ChatGameData,
  ChatReplyRef,
  ChatSendPayload,
  ChatSongData,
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
  ChatTypingBar,
  MentionAutocompletePopover,
  SpotifySongSearchPopover,
  resizeChatImageToDataUrl,
} from './ChatMessageMedia';
import { MakerAvatar } from './MakerAvatar';
import { StickerPicker } from './StickerPicker';

interface ChannelsViewProps {
  channels: ChatChannel[];
  messages: ChannelMessage[];
  makersById: Record<string, MakerProfile>;
  currentUserId?: string;
  isLiveSession?: boolean;
  typingUsers?: string[];
  onSelectChannel: (channelId: string) => void;
  onSendMessage: (channelId: string, payload: ChatSendPayload) => void;
  onTyping?: (channelId: string, isTyping?: boolean) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onOpenMaker: (makerId: string) => void;
  onToast?: (msg: string) => void;
}

export function ChannelsView({
  channels,
  messages,
  makersById,
  currentUserId,
  isLiveSession = false,
  typingUsers = [],
  onSelectChannel,
  onSendMessage,
  onTyping,
  onToggleReaction,
  onOpenMaker,
  onToast,
}: ChannelsViewProps) {
  const [activeChannelId, setActiveChannelId] = useState(channels[0]?.id ?? 'global');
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
  const [activeSoloGame, setActiveSoloGame] = useState<SoloGameId | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [mentionIndex, setMentionIndex] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const messageLogRef = useRef<HTMLDivElement | null>(null);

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

  const prevChannelIdRef = useRef(activeChannel.id);

  useEffect(() => {
    const el = messageLogRef.current;
    if (!el) return;
    const switched = prevChannelIdRef.current !== activeChannel.id;
    prevChannelIdRef.current = activeChannel.id;
    if (switched) {
      el.scrollTop = el.scrollHeight;
    } else {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [activeChannel.id, channelMessages.length, typingUsers.length]);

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
  };

  const handleSendGame = (gameData: ChatGameData) => {
    onSendMessage(activeChannel.id, {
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

  return (
    <div
      className="rounded-2xl border overflow-hidden grid grid-cols-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)] min-h-[560px] md:h-[calc(100vh-7rem)]"
      style={{
        backgroundColor: 'var(--studio-surface)',
        borderColor: 'var(--studio-border)',
      }}
    >
      {/* Channel List Column */}
      <aside
        className="md:col-span-4 lg:col-span-3 border-b md:border-b-0 md:border-r p-3 space-y-1 min-w-0 min-h-0 max-h-48 md:max-h-none overflow-y-auto studio-scrollbar"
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
          const active = ch.id === activeChannel.id;
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => handleSelect(ch.id)}
              className="w-full px-3 py-2 rounded-xl text-left text-sm flex items-center justify-between gap-2 studio-smooth cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--studio-surface)' : 'transparent',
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
      </aside>

      {/* Active Channel Stream */}
      <div
        className="md:col-span-8 lg:col-span-9 flex flex-col min-w-0 min-h-0 h-full relative"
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
          className="flex-1 min-h-[260px] md:min-h-0 overflow-y-auto studio-scrollbar p-4 sm:p-5 flex flex-col"
        >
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
                    {msg.songData ? (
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
                        alt="Attached cat sticker"
                        referrerPolicy="no-referrer"
                        className="w-28 h-28 object-contain sticker-outline-safe block"
                      />
                    )}

                    {msg.codeSnippet && (
                      <pre
                        className="p-3 rounded-2xl border text-xs font-mono-tabular overflow-x-auto w-full max-w-[460px]"
                        style={{
                          backgroundColor: 'var(--studio-surface-muted)',
                          borderColor: 'var(--studio-border)',
                        }}
                      >
                        <code>{msg.codeSnippet}</code>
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
                    <button
                      type="button"
                      onClick={() => onToggleReaction(msg.id, '🔥')}
                      aria-label="Add fire reaction"
                      className="opacity-0 group-hover:opacity-75 focus:opacity-100 p-1.5 rounded-full text-[11px] cursor-pointer studio-smooth shrink-0"
                      style={{
                        color: 'var(--studio-ink-muted)',
                        backgroundColor: 'var(--studio-surface-muted)',
                      }}
                    >
                      +🔥
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTo({
                          id: msg.id,
                          author: authorHandle,
                          body:
                            msg.text ||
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

                {/* Reactions */}
                {msg.reactions.length > 0 && (
                  <div
                    className={`mt-1 flex flex-wrap items-center gap-1 ${
                      isMe ? 'pr-1 justify-end' : 'pl-9'
                    }`}
                  >
                    {msg.reactions.map((r) => (
                      <button
                        key={r.emoji}
                        type="button"
                        onClick={() => onToggleReaction(msg.id, r.emoji)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-mono-tabular studio-smooth cursor-pointer"
                        style={{
                          borderColor: r.reacted
                            ? 'var(--studio-accent)'
                            : 'var(--studio-border)',
                          backgroundColor: r.reacted
                            ? 'var(--studio-surface-muted)'
                            : 'var(--studio-surface)',
                        }}
                      >
                        <span>{r.emoji}</span>
                        <span>{r.count}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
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
                onSendChatGame={handleSendGame}
                onOpenSoloGame={(id) => setActiveSoloGame(id)}
              />
            </div>
          )}

          {mentionCandidates.length > 0 && !pickerOpen && !songSearchOpen && !gamePickerOpen && (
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
                placeholder={`Message #${activeChannel.slug} (/song, /game, @mention)...`}
                aria-label={`Message #${activeChannel.slug}`}
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border text-sm bg-transparent focus:outline-none"
                style={{ borderColor: 'var(--studio-border)' }}
              />
              <button
                type="submit"
                disabled={uploadingImage || (!draft.trim() && !selectedSticker && !stagedImageUrl)}
                aria-label="Send channel message"
                className="px-3.5 sm:px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 studio-smooth cursor-pointer disabled:opacity-40 shrink-0"
                style={{
                  backgroundColor: 'var(--studio-accent)',
                  color: 'var(--studio-accent-ink)',
                }}
              >
                <Send size={14} />
                <span>Send</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Attach image"
                  title="Attach image"
                  className="p-2 rounded-xl border studio-smooth cursor-pointer shrink-0"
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
                  className="p-2 rounded-xl border studio-smooth cursor-pointer shrink-0"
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
                  className="p-2 rounded-xl border studio-smooth cursor-pointer shrink-0"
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
                  }}
                  aria-label="Open channel sticker picker"
                  title="Cat stickers"
                  className="p-2 rounded-xl border studio-smooth cursor-pointer shrink-0"
                  style={{
                    borderColor: 'var(--studio-border)',
                    backgroundColor: pickerOpen ? 'var(--studio-surface-muted)' : 'transparent',
                  }}
                >
                  <SmilePlus size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowCodeInput((v) => !v)}
                  aria-label="Toggle code snippet input"
                  title="Code snippet"
                  className="px-2.5 py-1.5 rounded-xl border text-xs font-mono-tabular studio-smooth cursor-pointer shrink-0"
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
                /song · /game · paste image
              </span>
            </div>
          </div>
        </form>
      </div>

      <SoloGameModal gameId={activeSoloGame} onClose={() => setActiveSoloGame(null)} />
      <ChatImageLightbox imageUrl={lightboxUrl} onClose={() => setLightboxUrl(null)} />
    </div>
  );
}
