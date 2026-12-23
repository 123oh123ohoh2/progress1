import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowUp,
  Check,
  Clock,
  Link2,
  LogOut,
  Maximize2,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Send,
  SkipForward,
  SmilePlus,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  MakerProfile,
  WatchChatMessage,
  WatchParticipant,
  WatchParty,
  WatchProtocolEvent,
  WatchQueueItem,
} from '../types/studio';
import { formatTimecode } from '../utils/studioLogic';
import { playReactionSound, playSendSound } from '../utils/soundEffects';
import {
  AMBIENT_PRESETS,
  DEFAULT_WATCH_PARTY_CODE,
  WATCH_CATEGORIES,
  buildWatchInviteUrl,
  computeSyncedElapsed,
  generateRoomCode,
  getNextQueueItem,
  makeWatchEventId,
  normalizeRoomCode,
  parseWatchMediaUrl,
} from '../utils/watchParty';
import { MakerAvatar } from './MakerAvatar';
import { StickerPicker } from './StickerPicker';
import { WatchMediaPlayer } from './WatchMediaPlayer';

interface WatchTogetherViewProps {
  parties: WatchParty[];
  activePartyCode: string;
  messages: WatchChatMessage[];
  participants: WatchParticipant[];
  participantsByRoom?: Record<string, WatchParticipant[]>;
  onlineMakers: MakerProfile[];
  currentUser: MakerProfile;
  isLiveSession: boolean;
  latestReaction?: { seq: number; emoji?: string; stickerUrl?: string; byHandle: string } | null;
  latestSyncNotice?: { seq: number; text: string } | null;
  muted?: boolean;
  volume?: number;
  onMutedChange?: (muted: boolean) => void;
  onVolumeChange?: (volume: number) => void;
  onPopOut?: () => void;
  onSelectParty: (code: string) => void;
  onCreateParty: (party: WatchParty) => void;
  onLeaveOrEndParty: (code: string, endForAll: boolean) => void;
  onDispatchEvent: (event: WatchProtocolEvent) => void;
  onSendChat: (text: string, stickerUrl?: string, timestampTagSec?: number) => void;
  onToast: (message: string) => void;
}

interface FloatingReaction {
  id: string;
  emoji?: string;
  stickerUrl?: string;
  leftPct: number;
}

const STAGE_CAT_REACTIONS = [
  { label: 'Shark Cat', url: '/assets/aistudio/sharkcat_f2075640.png' },
  { label: 'Vibe Dance', url: '/assets/aistudio/charles_589c50d6.png' },
  { label: 'Mwah', url: '/assets/aistudio/mwa_f0166b94.png' },
  { label: 'Wave Hi', url: '/assets/aistudio/hi_31bfce5e.png' },
];

const SOURCE_LABELS: Record<WatchQueueItem['sourceType'], string> = {
  youtube: 'YouTube',
  video: 'Video',
  ambient: 'Ambient',
};

export function WatchTogetherView({
  parties,
  activePartyCode,
  messages,
  participants,
  participantsByRoom = {},
  onlineMakers,
  currentUser,
  isLiveSession,
  latestReaction,
  latestSyncNotice,
  muted: mutedProp,
  volume: volumeProp,
  onMutedChange,
  onVolumeChange,
  onPopOut,
  onSelectParty,
  onCreateParty,
  onLeaveOrEndParty,
  onDispatchEvent,
  onSendChat,
  onToast,
}: WatchTogetherViewProps) {
  const activeParty = useMemo(
    () =>
      parties.find((p) => normalizeRoomCode(p.code) === normalizeRoomCode(activePartyCode)) ??
      parties[0],
    [parties, activePartyCode]
  );

  const activeItem = useMemo(() => {
    if (!activeParty) return null;
    return (
      activeParty.queue.find((q) => q.id === activeParty.playback.currentItemId) ??
      activeParty.queue[0] ??
      null
    );
  }, [activeParty]);

  const isHost =
    Boolean(activeParty) &&
    (activeParty.hostHandle.toLowerCase() === currentUser.handle.toLowerCase() ||
      activeParty.hostId === currentUser.id);

  // Local player display clock & seek trigger
  const [elapsedSec, setElapsedSec] = useState<number>(() =>
    activeParty && activeItem
      ? computeSyncedElapsed(activeParty.playback, activeItem.durationSec)
      : 0
  );
  const [seekTargetSec, setSeekTargetSec] = useState(0);
  const [seekVersion, setSeekVersion] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [durationOverrides, setDurationOverrides] = useState<Record<string, number>>({});
  const [titleOverrides, setTitleOverrides] = useState<Record<string, string>>({});
  const [localMuted, setLocalMuted] = useState(false);
  const [localVolume, setLocalVolume] = useState(0.85);
  const [viewersOpen, setViewersOpen] = useState(false);
  const muted = mutedProp ?? localMuted;
  const volume = volumeProp ?? localVolume;
  const setMuted = (next: boolean | ((prev: boolean) => boolean)) => {
    const val = typeof next === 'function' ? next(muted) : next;
    if (onMutedChange) onMutedChange(val);
    else setLocalMuted(val);
  };
  const setVolume = (val: number) => {
    if (onVolumeChange) onVolumeChange(val);
    else setLocalVolume(val);
  };
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Chat & UI state
  const [chatInput, setChatInput] = useState('');
  const [chatSticker, setChatSticker] = useState<string | undefined>(undefined);
  const [tagCurrentTime, setTagCurrentTime] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [floating, setFloating] = useState<FloatingReaction[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Create & Join party state
  const [createOpen, setCreateOpen] = useState(false);
  const [newPartyTitle, setNewPartyTitle] = useState('');
  const [newPartyCode, setNewPartyCode] = useState('');
  const [newPartyCategory, setNewPartyCategory] = useState<string>(WATCH_CATEGORIES[0]);
  const [newPartyMediaUrl, setNewPartyMediaUrl] = useState('');
  const [newPartyPresetId, setNewPartyPresetId] = useState<string>(AMBIENT_PRESETS[0].id);
  const [createError, setCreateError] = useState<string | null>(null);
  const [joinCodeInput, setJoinCodeInput] = useState('');

  // Add to Queue state
  const [addUrlInput, setAddUrlInput] = useState('');
  const [addTitleInput, setAddTitleInput] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const lastPlaybackStampRef = useRef<string>('');
  const lastEndedItemRef = useRef<string | null>(null);

  const effectiveDuration = activeItem
    ? durationOverrides[activeItem.id] || activeItem.durationSec || 0
    : 0;

  const isPlaying = Boolean(activeParty?.playback.isPlaying && activeItem);

  // Sync local seek target when remote/local playback state updates
  useEffect(() => {
    if (!activeParty || !activeItem) return;
    const pb = activeParty.playback;
    const stamp = `${activeParty.code}|${pb.currentItemId}|${pb.isPlaying}|${pb.updatedAt}`;
    if (lastPlaybackStampRef.current === '') {
      lastPlaybackStampRef.current = stamp;
      const target = computeSyncedElapsed(pb, effectiveDuration);
      setElapsedSec(target);
      setSeekTargetSec(target);
      return;
    }
    if (stamp === lastPlaybackStampRef.current) return;
    lastPlaybackStampRef.current = stamp;
    const target = computeSyncedElapsed(pb, effectiveDuration);
    setElapsedSec(target);
    setSeekTargetSec(target);
    setSeekVersion((v) => v + 1);
  }, [
    activeParty?.code,
    activeParty?.playback.currentItemId,
    activeParty?.playback.isPlaying,
    activeParty?.playback.elapsedSec,
    activeParty?.playback.updatedAt,
    activeItem?.id,
    effectiveDuration,
  ]);

  // Ambient playback timer (YouTube & direct video update via player callbacks)
  useEffect(() => {
    if (!isPlaying || !activeItem || activeItem.sourceType !== 'ambient') return;
    const timer = window.setInterval(() => {
      if (isScrubbing) return;
      setElapsedSec((prev) => {
        const dur = effectiveDuration || 180;
        if (prev + 1 >= dur) {
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, activeItem?.id, activeItem?.sourceType, effectiveDuration, isScrubbing]);

  // Reset ended guard when item switches
  useEffect(() => {
    lastEndedItemRef.current = null;
  }, [activeItem?.id]);

  // Show remote reactions
  useEffect(() => {
    if (!latestReaction) return;
    const id = `rx-${latestReaction.seq}-${Date.now()}`;
    const leftPct = 14 + Math.floor(Math.random() * 72);
    setFloating((prev) => [
      ...prev.slice(-10),
      { id, emoji: latestReaction.emoji, stickerUrl: latestReaction.stickerUrl, leftPct },
    ]);
    playReactionSound();
    const t = window.setTimeout(() => {
      setFloating((prev) => prev.filter((item) => item.id !== id));
    }, 1700);
    return () => window.clearTimeout(t);
  }, [latestReaction?.seq]);

  // Show remote sync notices
  useEffect(() => {
    if (!latestSyncNotice) return;
    setSyncNotice(latestSyncNotice.text);
    const t = window.setTimeout(() => setSyncNotice(null), 2200);
    return () => window.clearTimeout(t);
  }, [latestSyncNotice?.seq]);

  // Auto-scroll room chat when new messages arrive
  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, activeParty?.code]);

  // Track browser fullscreen state
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const flashNotice = (text: string) => {
    setSyncNotice(text);
    window.setTimeout(() => {
      setSyncNotice((cur) => (cur === text ? null : cur));
    }, 2000);
  };

  const emitPlayback = (next: {
    currentItemId?: string | null;
    isPlaying: boolean;
    elapsedSec: number;
  }) => {
    if (!activeParty) return;
    const ts = Date.now();
    onDispatchEvent({
      type: 'playback',
      eventId: makeWatchEventId('pb'),
      roomCode: activeParty.code,
      playback: {
        currentItemId: next.currentItemId !== undefined ? next.currentItemId : activeItem?.id ?? null,
        isPlaying: next.isPlaying,
        elapsedSec: Math.max(0, next.elapsedSec),
        updatedAt: ts,
        updatedByHandle: currentUser.handle,
      },
      ts,
    });
  };

  const handleTogglePlay = () => {
    if (!activeItem) return;
    const nextPlaying = !isPlaying;
    emitPlayback({ isPlaying: nextPlaying, elapsedSec });
    flashNotice(nextPlaying ? 'Playing for everyone' : `Paused at ${formatTimecode(elapsedSec)}`);
  };

  const handleSeekCommit = (targetSec: number) => {
    setIsScrubbing(false);
    setElapsedSec(targetSec);
    setSeekTargetSec(targetSec);
    setSeekVersion((v) => v + 1);
    emitPlayback({ isPlaying, elapsedSec: targetSec });
    flashNotice(`Jumped to ${formatTimecode(targetSec)}`);
  };

  const handleSyncNow = () => {
    if (!activeParty || !activeItem) return;
    const synced = computeSyncedElapsed(activeParty.playback, effectiveDuration);
    setElapsedSec(synced);
    setSeekTargetSec(synced);
    setSeekVersion((v) => v + 1);
    flashNotice(
      activeParty.playback.isPlaying
        ? `Synced at ${formatTimecode(synced)}`
        : `Paused in sync at ${formatTimecode(synced)}`
    );
  };

  const handlePlayQueueItem = (item: WatchQueueItem) => {
    setElapsedSec(0);
    setSeekTargetSec(0);
    setSeekVersion((v) => v + 1);
    emitPlayback({ currentItemId: item.id, isPlaying: true, elapsedSec: 0 });
    flashNotice(`Now playing: ${item.title}`);
  };

  const handleSkipNext = () => {
    if (!activeParty) return;
    const next = getNextQueueItem(activeParty.queue, activeItem?.id ?? null);
    if (!next) {
      flashNotice('End of queue');
      return;
    }
    handlePlayQueueItem(next);
  };

  const handleMediaEnded = (endedItemId: string) => {
    if (!activeParty || lastEndedItemRef.current === endedItemId) return;
    lastEndedItemRef.current = endedItemId;
    const next = getNextQueueItem(activeParty.queue, endedItemId);
    if (next) {
      handlePlayQueueItem(next);
    } else if (activeItem?.sourceType === 'ambient') {
      handleSeekCommit(0);
    } else {
      emitPlayback({ currentItemId: endedItemId, isPlaying: false, elapsedSec: effectiveDuration });
    }
  };

  const handleTriggerReaction = (payload: { emoji?: string; stickerUrl?: string }) => {
    if (!activeParty) return;
    const id = `local-${Date.now()}-${Math.random()}`;
    const leftPct = 14 + Math.floor(Math.random() * 72);
    setFloating((prev) => [...prev.slice(-10), { id, ...payload, leftPct }]);
    playReactionSound();
    window.setTimeout(() => {
      setFloating((prev) => prev.filter((item) => item.id !== id));
    }, 1700);
    onDispatchEvent({
      type: 'react',
      eventId: makeWatchEventId('rx'),
      roomCode: activeParty.code,
      byHandle: currentUser.handle,
      emoji: payload.emoji,
      stickerUrl: payload.stickerUrl,
      ts: Date.now(),
    });
  };

  const handleAddMediaToQueue = (playNow: boolean) => {
    if (!activeParty) return;
    setAddError(null);
    const parsed = parseWatchMediaUrl(addUrlInput);
    if (!parsed.ok) {
      setAddError(parsed.error);
      return;
    }

    const customTitle = addTitleInput.trim();
    const ts = Date.now();
    const item: WatchQueueItem =
      parsed.sourceType === 'youtube'
        ? {
            id: `q-${ts.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            title: customTitle || parsed.suggestedTitle,
            sourceType: 'youtube',
            sourceUrl: parsed.sourceUrl,
            youtubeId: parsed.youtubeId,
            thumbnailUrl: parsed.thumbnailUrl,
            durationSec: 0,
            addedByHandle: currentUser.handle,
            addedByName: currentUser.name,
            addedAt: ts,
          }
        : {
            id: `q-${ts.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            title: customTitle || parsed.suggestedTitle,
            sourceType: 'video',
            sourceUrl: parsed.sourceUrl,
            durationSec: 0,
            addedByHandle: currentUser.handle,
            addedByName: currentUser.name,
            addedAt: ts,
          };

    onDispatchEvent({
      type: 'queue_add',
      eventId: makeWatchEventId('qa'),
      roomCode: activeParty.code,
      item,
      playNow,
      ts,
    });

    if (playNow && parsed.startSec > 0) {
      setSeekTargetSec(parsed.startSec);
      setSeekVersion((v) => v + 1);
      emitPlayback({ currentItemId: item.id, isPlaying: true, elapsedSec: parsed.startSec });
    }

    setAddUrlInput('');
    setAddTitleInput('');
    onToast(playNow ? `Playing "${item.title}"` : `Added "${item.title}" to queue`);
  };

  const handleAddAmbientPreset = (presetId: string) => {
    if (!activeParty) return;
    const preset = AMBIENT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const ts = Date.now();
    const item: WatchQueueItem = {
      id: `q-${ts.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: preset.title,
      sourceType: 'ambient',
      visualMode: preset.visualMode,
      accentHex: preset.accentHex,
      durationSec: preset.durationSec,
      addedByHandle: currentUser.handle,
      addedByName: currentUser.name,
      addedAt: ts,
    };
    onDispatchEvent({
      type: 'queue_add',
      eventId: makeWatchEventId('qa'),
      roomCode: activeParty.code,
      item,
      playNow: false,
      ts,
    });
    onToast(`Queued "${preset.title}"`);
  };

  const handleCreatePartySubmit = (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const title = newPartyTitle.trim();
    if (!title) {
      setCreateError('Give your party a title.');
      return;
    }

    const code = normalizeRoomCode(newPartyCode) || generateRoomCode();
    if (code === DEFAULT_WATCH_PARTY_CODE) {
      setCreateError('Choose a different room code than studio-lounge.');
      return;
    }

    const ts = Date.now();
    let initialItem: WatchQueueItem;
    const trimmedUrl = newPartyMediaUrl.trim();
    if (trimmedUrl) {
      const parsed = parseWatchMediaUrl(trimmedUrl);
      if (!parsed.ok) {
        setCreateError(parsed.error);
        return;
      }
      initialItem =
        parsed.sourceType === 'youtube'
          ? {
              id: `q-${ts.toString(36)}-init`,
              title: parsed.suggestedTitle,
              sourceType: 'youtube',
              sourceUrl: parsed.sourceUrl,
              youtubeId: parsed.youtubeId,
              thumbnailUrl: parsed.thumbnailUrl,
              durationSec: 0,
              addedByHandle: currentUser.handle,
              addedByName: currentUser.name,
              addedAt: ts,
            }
          : {
              id: `q-${ts.toString(36)}-init`,
              title: parsed.suggestedTitle,
              sourceType: 'video',
              sourceUrl: parsed.sourceUrl,
              durationSec: 0,
              addedByHandle: currentUser.handle,
              addedByName: currentUser.name,
              addedAt: ts,
            };
    } else {
      const preset =
        AMBIENT_PRESETS.find((p) => p.id === newPartyPresetId) ?? AMBIENT_PRESETS[0];
      initialItem = {
        id: `q-${ts.toString(36)}-init`,
        title: preset.title,
        sourceType: 'ambient',
        visualMode: preset.visualMode,
        accentHex: preset.accentHex,
        durationSec: preset.durationSec,
        addedByHandle: currentUser.handle,
        addedByName: currentUser.name,
        addedAt: ts,
      };
    }

    const party: WatchParty = {
      code,
      title,
      category: newPartyCategory,
      hostId: currentUser.id,
      hostName: currentUser.name,
      hostHandle: currentUser.handle,
      createdAt: ts,
      queue: [initialItem],
      playback: {
        currentItemId: initialItem.id,
        isPlaying: true,
        elapsedSec: 0,
        updatedAt: ts,
        updatedByHandle: currentUser.handle,
      },
    };

    onCreateParty(party);
    setCreateOpen(false);
    setNewPartyTitle('');
    setNewPartyCode('');
    setNewPartyMediaUrl('');
    setCreateError(null);
  };

  const handleJoinByCode = (e: FormEvent) => {
    e.preventDefault();
    const normalized = normalizeRoomCode(joinCodeInput);
    if (!normalized) return;
    onSelectParty(normalized);
    setJoinCodeInput('');
  };

  const handleCopyInvite = async (code: string) => {
    const url = buildWatchInviteUrl(code);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(code);
      onToast(`Copied invite link for #${code}`);
      window.setTimeout(() => setCopiedCode((cur) => (cur === code ? null : cur)), 1800);
    } catch {
      onToast(`Invite code: ${code}`);
    }
  };

  const handleToggleFullscreen = () => {
    const el = stageWrapRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (el.requestFullscreen) {
      void el.requestFullscreen();
    }
  };

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed && !chatSticker) return;
    playSendSound();
    onSendChat(trimmed, chatSticker, tagCurrentTime ? Math.floor(elapsedSec) : undefined);
    setChatInput('');
    setChatSticker(undefined);
    setTagCurrentTime(false);
    setPickerOpen(false);
  };

  const addUrlPreview = useMemo(() => {
    if (!addUrlInput.trim()) return null;
    return parseWatchMediaUrl(addUrlInput);
  }, [addUrlInput]);

  // Combine live room participants with matching MakerProfiles for avatars
  const watcherAvatars = useMemo(() => {
    const byHandle = new Map<string, MakerProfile>();
    for (const m of onlineMakers) {
      byHandle.set(m.handle.toLowerCase(), m);
    }
    const list: MakerProfile[] = [];
    const seen = new Set<string>();
    const pushIfNew = (p: WatchParticipant) => {
      const key = p.handle.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      const found = byHandle.get(key);
      if (found) {
        list.push(found);
      } else {
        list.push({
          id: p.id,
          name: p.name,
          handle: p.handle,
          avatarColor: '#5B6472',
          avatarInitials: (p.name || p.handle).slice(0, 2).toUpperCase(),
          role: 'Viewer',
          bio: '',
          streakDays: 0,
          online: true,
          statusText: 'watching',
          following: false,
        });
      }
    };
    pushIfNew({ id: currentUser.id, name: currentUser.name, handle: currentUser.handle, lastSeenAt: Date.now() });
    participants.forEach(pushIfNew);
    return list;
  }, [onlineMakers, participants, currentUser]);

  const activeTitle = activeItem ? titleOverrides[activeItem.id] || activeItem.title : 'Empty Stage';

  return (
    <div className="space-y-5">
      {/* Header + Join / New Party Actions */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Watch Together</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--studio-ink-muted)' }}>
            {isLiveSession
              ? 'Host synced YouTube, video, or ambient rooms with friends and live chat.'
              : 'Host synced watch parties across browser tabs. Sign in to sync with friends everywhere.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleJoinByCode} className="flex items-center gap-1.5">
            <input
              type="text"
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(e.target.value)}
              placeholder="Room code..."
              aria-label="Join watch party by room code"
              className="w-32 sm:w-36 px-3 py-1.5 rounded-xl border text-xs bg-transparent font-mono-tabular focus:outline-none"
              style={{ borderColor: 'var(--studio-border)' }}
            />
            <button
              type="submit"
              disabled={!joinCodeInput.trim()}
              className="px-3 py-1.5 rounded-xl border text-xs font-medium studio-smooth cursor-pointer disabled:opacity-40"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              Join
            </button>
          </form>

          <button
            type="button"
            onClick={() => setCreateOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold studio-smooth cursor-pointer"
            style={{
              backgroundColor: 'var(--studio-accent)',
              color: 'var(--studio-accent-ink)',
            }}
          >
            <Plus size={14} />
            <span>Start Party</span>
          </button>
        </div>
      </div>

      {/* Create Party Form Panel */}
      {createOpen && (
        <form
          onSubmit={handleCreatePartySubmit}
          className="rounded-2xl border p-4 sm:p-5 space-y-4"
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold">Start a Watch Party</h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--studio-ink-muted)' }}>
                Pick a room name and optionally start with a YouTube or direct video link.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              aria-label="Close new party form"
              className="p-1.5 rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              <X size={14} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 block sm:col-span-2">
              <span className="text-xs font-medium">Party Title</span>
              <input
                type="text"
                value={newPartyTitle}
                onChange={(e) => setNewPartyTitle(e.target.value)}
                placeholder="Late Night Shader Session"
                maxLength={64}
                className="w-full px-3 py-2 rounded-xl border text-sm bg-transparent focus:outline-none"
                style={{ borderColor: 'var(--studio-border)' }}
                required
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-xs font-medium">Category</span>
              <select
                value={newPartyCategory}
                onChange={(e) => setNewPartyCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border text-sm bg-transparent focus:outline-none"
                style={{
                  borderColor: 'var(--studio-border)',
                  backgroundColor: 'var(--studio-surface)',
                }}
              >
                {WATCH_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 block">
              <span className="text-xs font-medium">Invite Code (optional)</span>
              <input
                type="text"
                value={newPartyCode}
                onChange={(e) => setNewPartyCode(e.target.value)}
                placeholder="auto-generated"
                maxLength={32}
                className="w-full px-3 py-2 rounded-xl border text-sm font-mono-tabular bg-transparent focus:outline-none"
                style={{ borderColor: 'var(--studio-border)' }}
              />
            </label>

            <label className="space-y-1 block sm:col-span-2">
              <span className="text-xs font-medium">Starting Video URL (optional)</span>
              <input
                type="url"
                value={newPartyMediaUrl}
                onChange={(e) => setNewPartyMediaUrl(e.target.value)}
                placeholder="https://youtube.com/watch?v=... or .mp4/.webm URL"
                className="w-full px-3 py-2 rounded-xl border text-sm bg-transparent focus:outline-none"
                style={{ borderColor: 'var(--studio-border)' }}
              />
            </label>
          </div>

          {!newPartyMediaUrl.trim() && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium" style={{ color: 'var(--studio-ink-muted)' }}>
                Or open with an ambient canvas stream:
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {AMBIENT_PRESETS.map((preset) => {
                  const selected = newPartyPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setNewPartyPresetId(preset.id)}
                      className="text-left px-3 py-2 rounded-xl border text-xs studio-smooth cursor-pointer"
                      style={{
                        borderColor: selected ? 'var(--studio-accent)' : 'var(--studio-border)',
                        backgroundColor: selected ? 'var(--studio-surface-muted)' : 'transparent',
                      }}
                    >
                      <span
                        className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle"
                        style={{ backgroundColor: preset.accentHex }}
                      />
                      <span className="font-medium align-middle">{preset.visualMode}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {createError && (
            <p className="text-xs text-red-500 font-medium">{createError}</p>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-3.5 py-2 rounded-xl border text-xs font-medium cursor-pointer"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--studio-accent)',
                color: 'var(--studio-accent-ink)',
              }}
            >
              Create &amp; Enter Party
            </button>
          </div>
        </form>
      )}

      {/* Active Parties Lobby Strip */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
          <span className="font-medium uppercase tracking-wider text-[11px]">Active Parties</span>
          <span className="font-mono-tabular">{parties.filter((p) => !p.ended).length} open</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {parties
            .filter((p) => !p.ended)
            .map((party) => {
              const selected = normalizeRoomCode(party.code) === normalizeRoomCode(activeParty?.code || '');
              const currentMedia =
                party.queue.find((q) => q.id === party.playback.currentItemId) ?? party.queue[0];
              const accent = currentMedia?.accentHex || 'var(--studio-accent)';
              const partyCodeNorm = normalizeRoomCode(party.code);
              const roomViewerSet = new Set(
                (participantsByRoom[partyCodeNorm] || []).map((p) => p.handle.toLowerCase())
              );
              if (selected && currentUser.handle) {
                roomViewerSet.add(currentUser.handle.toLowerCase());
              }
              const viewerCount = roomViewerSet.size;
              return (
                <button
                  key={party.code}
                  type="button"
                  onClick={() => onSelectParty(party.code)}
                  className="text-left p-3 rounded-xl border studio-smooth cursor-pointer flex items-center gap-3 min-w-0"
                  style={{
                    backgroundColor: 'var(--studio-surface)',
                    borderColor: selected ? 'var(--studio-accent)' : 'var(--studio-border)',
                  }}
                >
                  <div
                    className="w-10 h-10 rounded-lg shrink-0 overflow-hidden flex items-center justify-center"
                    style={{ backgroundColor: '#121316' }}
                  >
                    {currentMedia?.thumbnailUrl && currentMedia.sourceType === 'youtube' ? (
                      <img
                        src={currentMedia.thumbnailUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Radio size={16} style={{ color: accent }} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold truncate">{party.title}</span>
                      <span
                        className="text-[11px] font-semibold shrink-0"
                        style={{ color: selected ? 'var(--studio-accent)' : 'var(--studio-ink-muted)' }}
                      >
                        {selected ? 'Active' : 'Join'}
                      </span>
                    </div>
                    <div
                      className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular mt-0.5"
                      style={{ color: 'var(--studio-ink-muted)' }}
                    >
                      <span className="truncate min-w-0">
                        @{party.hostHandle} · #{party.code}
                      </span>
                      <span className="shrink-0">
                        {viewerCount > 0 ? `${viewerCount} watching` : `${party.queue.length} queued`}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
        </div>
      </div>

      {/* Main Active Party Stage + Chat */}
      {activeParty && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Left: Cinema Stage + Controls + Queue */}
          <div className="xl:col-span-8 space-y-4">
            <div
              className="rounded-2xl border overflow-hidden"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              {/* Party Info Bar */}
              <div
                className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
                style={{ borderColor: 'var(--studio-border)' }}
              >
                <div className="min-w-0 flex items-center gap-2">
                  <span className="font-display text-sm font-semibold truncate">
                    {activeParty.title}
                  </span>
                  <span
                    className="text-[11px] font-mono-tabular px-2 py-0.5 rounded-md border shrink-0"
                    style={{
                      borderColor: 'var(--studio-border)',
                      color: 'var(--studio-ink-muted)',
                    }}
                  >
                    #{activeParty.code}
                  </span>
                  <span
                    className="text-xs hidden sm:inline truncate"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    Host @{activeParty.hostHandle}
                  </span>
                </div>

                <div className="flex items-center gap-2 relative">
                  <button
                    type="button"
                    onClick={() => setViewersOpen((o) => !o)}
                    aria-expanded={viewersOpen}
                    aria-label={`${watcherAvatars.length} watching in room`}
                    title="View everyone in this room"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-mono-tabular studio-smooth cursor-pointer"
                    style={{
                      borderColor: viewersOpen ? 'var(--studio-accent)' : 'var(--studio-border)',
                      color: viewersOpen ? 'var(--studio-accent)' : 'var(--studio-ink-muted)',
                    }}
                  >
                    <Users size={13} />
                    <span>{watcherAvatars.length}</span>
                  </button>

                  {viewersOpen && (
                    <div
                      role="dialog"
                      aria-label="People in this watch party"
                      className="absolute right-0 top-full mt-2 w-60 rounded-xl border p-2.5 shadow-xl z-30 space-y-2"
                      style={{
                        backgroundColor: 'var(--studio-surface)',
                        borderColor: 'var(--studio-border)',
                      }}
                    >
                      <div className="flex items-center justify-between px-1">
                        <span
                          className="text-[11px] font-semibold uppercase tracking-wider"
                          style={{ color: 'var(--studio-ink-muted)' }}
                        >
                          In room · {watcherAvatars.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => setViewersOpen(false)}
                          aria-label="Close viewers list"
                          className="p-0.5 rounded opacity-60 hover:opacity-100 cursor-pointer"
                        >
                          <X size={13} />
                        </button>
                      </div>
                      <div className="max-h-56 overflow-y-auto studio-scrollbar space-y-1">
                        {watcherAvatars.map((w) => {
                          const isMe = w.handle.toLowerCase() === currentUser.handle.toLowerCase();
                          const isPartyHost =
                            w.handle.toLowerCase() === activeParty.hostHandle.toLowerCase();
                          return (
                            <div
                              key={w.handle}
                              className="flex items-center gap-2 px-1.5 py-1 rounded-lg"
                              style={{ backgroundColor: 'var(--studio-surface-muted)' }}
                            >
                              <MakerAvatar maker={w} size="sm" showListeningRing={false} />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold truncate">
                                  {w.name}
                                  {isMe ? ' (you)' : ''}
                                </div>
                                <div
                                  className="text-[11px] font-mono-tabular truncate"
                                  style={{ color: 'var(--studio-ink-muted)' }}
                                >
                                  @{w.handle}
                                  {isPartyHost ? ' · Host' : ''}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {onPopOut && activeItem && (
                    <button
                      type="button"
                      onClick={onPopOut}
                      aria-label="Pop out stream"
                      title="Pop out mini player"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium studio-smooth cursor-pointer"
                      style={{ borderColor: 'var(--studio-border)' }}
                    >
                      <PictureInPicture2 size={12} />
                      <span className="hidden sm:inline">Pop out</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopyInvite(activeParty.code)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium studio-smooth cursor-pointer"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    {copiedCode === activeParty.code ? <Check size={12} /> : <Link2 size={12} />}
                    <span>{copiedCode === activeParty.code ? 'Copied' : 'Invite'}</span>
                  </button>

                  {!activeParty.isDefault && (
                    <button
                      type="button"
                      onClick={() => onLeaveOrEndParty(activeParty.code, isHost)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-medium studio-smooth cursor-pointer hover:text-red-500"
                      style={{ borderColor: 'var(--studio-border)' }}
                    >
                      <LogOut size={12} />
                      <span>{isHost ? 'End' : 'Leave'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Stage Canvas / Video / YouTube */}
              <div
                ref={stageWrapRef}
                className="relative aspect-video bg-[#121316] overflow-hidden"
              >
                <WatchMediaPlayer
                  item={activeItem}
                  isPlaying={isPlaying}
                  muted={muted}
                  volume={volume}
                  seekTargetSec={seekTargetSec}
                  seekVersion={seekVersion}
                  elapsedSec={elapsedSec}
                  onTimeUpdate={(sec) => {
                    if (!isScrubbing) setElapsedSec(sec);
                  }}
                  onDurationDetected={(itemId, dur) => {
                    setDurationOverrides((prev) =>
                      prev[itemId] === dur ? prev : { ...prev, [itemId]: dur }
                    );
                  }}
                  onTitleDetected={(itemId, title) => {
                    setTitleOverrides((prev) =>
                      prev[itemId] === title ? prev : { ...prev, [itemId]: title }
                    );
                  }}
                  onEnded={handleMediaEnded}
                  onUserPlaybackToggle={(playing) => {
                    emitPlayback({ isPlaying: playing, elapsedSec });
                  }}
                />

                {/* Top Overlay Info */}
                <div className="absolute top-3 left-3.5 right-3.5 flex items-center justify-between gap-2 pointer-events-none">
                  <div className="px-2.5 py-1 rounded-lg bg-black/65 text-white text-xs font-medium backdrop-blur-xs truncate max-w-[72%]">
                    {activeItem ? `${SOURCE_LABELS[activeItem.sourceType]} · ${activeTitle}` : 'Empty Stage'}
                  </div>
                  {syncNotice && (
                    <div className="px-2.5 py-1 rounded-lg bg-emerald-600/90 text-white text-xs font-medium shrink-0">
                      {syncNotice}
                    </div>
                  )}
                </div>

                {/* Floating Reactions */}
                {floating.map((item) => (
                  <span
                    key={item.id}
                    className="pointer-events-none absolute bottom-12 text-2xl animate-bounce"
                    style={{ left: `${item.leftPct}%` }}
                    aria-hidden="true"
                  >
                    {item.stickerUrl ? (
                      <img
                        src={item.stickerUrl}
                        alt=""
                        className="w-12 h-12 object-contain sticker-outline-safe"
                      />
                    ) : (
                      item.emoji
                    )}
                  </span>
                ))}
              </div>

              {/* Playback Controls Bar */}
              <div className="p-4 space-y-3">
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    disabled={!activeItem}
                    aria-label={isPlaying ? 'Pause stream' : 'Play stream'}
                    className="w-9 h-9 rounded-xl flex items-center justify-center studio-smooth cursor-pointer shrink-0 disabled:opacity-40"
                    style={{
                      backgroundColor: 'var(--studio-accent)',
                      color: 'var(--studio-accent-ink)',
                    }}
                  >
                    {isPlaying ? <Pause size={16} /> : <Play size={16} className="fill-current" />}
                  </button>

                  <button
                    type="button"
                    onClick={handleSkipNext}
                    disabled={!activeItem || !getNextQueueItem(activeParty.queue, activeItem.id)}
                    aria-label="Skip to next in queue"
                    className="p-2 rounded-xl border studio-smooth cursor-pointer shrink-0 disabled:opacity-35"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    <SkipForward size={14} />
                  </button>

                  <span className="text-xs font-mono-tabular w-11 shrink-0">
                    {formatTimecode(elapsedSec)}
                  </span>

                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, effectiveDuration)}
                    value={Math.min(elapsedSec, Math.max(1, effectiveDuration))}
                    disabled={!activeItem || effectiveDuration <= 0}
                    onMouseDown={() => setIsScrubbing(true)}
                    onTouchStart={() => setIsScrubbing(true)}
                    onChange={(e) => setElapsedSec(Number(e.target.value))}
                    onMouseUp={(e) => handleSeekCommit(Number(e.currentTarget.value))}
                    onTouchEnd={(e) => handleSeekCommit(Number(e.currentTarget.value))}
                    onKeyUp={(e) => handleSeekCommit(Number(e.currentTarget.value))}
                    aria-label="Seek stream timeline"
                    className="flex-1 cursor-pointer accent-current disabled:opacity-40"
                    style={{ color: 'var(--studio-accent)' }}
                  />

                  <span
                    className="text-xs font-mono-tabular w-11 text-right shrink-0"
                    style={{ color: 'var(--studio-ink-muted)' }}
                  >
                    {effectiveDuration > 0 ? formatTimecode(effectiveDuration) : '--:--'}
                  </span>

                  {activeItem && activeItem.sourceType !== 'ambient' && (
                    <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setMuted((m) => !m)}
                        aria-label={muted ? 'Unmute video' : 'Mute video'}
                        className="p-1.5 rounded-lg border cursor-pointer"
                        style={{ borderColor: 'var(--studio-border)' }}
                      >
                        {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={muted ? 0 : volume}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setVolume(v);
                          if (v > 0 && muted) setMuted(false);
                        }}
                        aria-label="Player volume"
                        className="w-16 cursor-pointer accent-current"
                        style={{ color: 'var(--studio-accent)' }}
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleSyncNow}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium studio-smooth cursor-pointer shrink-0"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    <RefreshCw size={12} />
                    <span className="hidden sm:inline">Sync</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleFullscreen}
                    aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                    className="p-1.5 rounded-lg border studio-smooth cursor-pointer shrink-0"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                  </button>
                </div>

                {/* Quick Reactions & Watchers */}
                <div
                  className="pt-3 border-t flex flex-wrap items-center justify-between gap-3"
                  style={{ borderColor: 'var(--studio-border)' }}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs mr-1" style={{ color: 'var(--studio-ink-muted)' }}>
                      React:
                    </span>
                    {['🔥', '⚡', '👏', '✨'].map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => handleTriggerReaction({ emoji })}
                        aria-label={`Send ${emoji} reaction`}
                        className="px-2.5 py-1 rounded-lg border text-sm hover:scale-105 studio-smooth cursor-pointer"
                        style={{ borderColor: 'var(--studio-border)' }}
                      >
                        {emoji}
                      </button>
                    ))}
                    {STAGE_CAT_REACTIONS.map((cat) => (
                      <button
                        key={cat.label}
                        type="button"
                        onClick={() => handleTriggerReaction({ stickerUrl: cat.url })}
                        aria-label={`Send ${cat.label} stage sticker`}
                        title={cat.label}
                        className="p-1 rounded-lg border hover:scale-105 studio-smooth cursor-pointer"
                        style={{
                          borderColor: 'var(--studio-border)',
                          backgroundColor: 'var(--studio-sticker-bg)',
                        }}
                      >
                        <img
                          src={cat.url}
                          alt={cat.label}
                          referrerPolicy="no-referrer"
                          className="w-6 h-6 object-contain"
                        />
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setViewersOpen((o) => !o)}
                    aria-label={`View ${watcherAvatars.length} people in room`}
                    title="View everyone in this room"
                    className="flex items-center gap-2 text-xs rounded-lg px-2 py-1 hover:opacity-90 studio-smooth cursor-pointer"
                    style={{ backgroundColor: viewersOpen ? 'var(--studio-surface-muted)' : 'transparent' }}
                  >
                    <span style={{ color: 'var(--studio-ink-muted)' }}>
                      In room ({watcherAvatars.length}):
                    </span>
                    <div className="flex items-center -space-x-1.5">
                      {watcherAvatars.slice(0, 6).map((w) => (
                        <span key={w.handle} title={`${w.name} (@${w.handle})`}>
                          <MakerAvatar maker={w} size="sm" showListeningRing={false} />
                        </span>
                      ))}
                      {watcherAvatars.length > 6 && (
                        <span
                          className="w-7 h-7 rounded-full border text-[10px] font-mono-tabular font-semibold flex items-center justify-center"
                          style={{
                            backgroundColor: 'var(--studio-surface-muted)',
                            borderColor: 'var(--studio-border)',
                          }}
                        >
                          +{watcherAvatars.length - 6}
                        </span>
                      )}
                    </div>
                  </button>
                </div>
              </div>
            </div>

            {/* Add to Queue Panel */}
            <div
              className="rounded-2xl border p-4 space-y-3"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-semibold">Add to Queue</h2>
                <span className="text-[11px]" style={{ color: 'var(--studio-ink-muted)' }}>
                  YouTube links or direct .mp4 / .webm / .ogg URLs
                </span>
              </div>

              <div className="space-y-2">
                <input
                  type="url"
                  value={addUrlInput}
                  onChange={(e) => {
                    setAddUrlInput(e.target.value);
                    if (addError) setAddError(null);
                  }}
                  placeholder="Paste a YouTube or direct video URL..."
                  aria-label="Video URL to add to queue"
                  className="w-full px-3 py-2 rounded-xl border text-sm bg-transparent focus:outline-none"
                  style={{ borderColor: 'var(--studio-border)' }}
                />
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <input
                    type="text"
                    value={addTitleInput}
                    onChange={(e) => setAddTitleInput(e.target.value)}
                    placeholder="Custom title (optional)"
                    aria-label="Custom queue item title"
                    maxLength={80}
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border text-sm bg-transparent focus:outline-none"
                    style={{ borderColor: 'var(--studio-border)' }}
                  />
                  <button
                    type="button"
                    onClick={() => handleAddMediaToQueue(false)}
                    disabled={!addUrlInput.trim()}
                    className="px-3.5 py-2 rounded-xl border text-xs font-medium whitespace-nowrap studio-smooth cursor-pointer disabled:opacity-40 shrink-0"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    Queue
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddMediaToQueue(true)}
                    disabled={!addUrlInput.trim()}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap studio-smooth cursor-pointer disabled:opacity-40 shrink-0"
                    style={{
                      backgroundColor: 'var(--studio-accent)',
                      color: 'var(--studio-accent-ink)',
                    }}
                  >
                    Play Now
                  </button>
                </div>
              </div>

              {addError && <p className="text-xs text-red-500 font-medium">{addError}</p>}
              {!addError && addUrlPreview?.ok && (
                <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
                  <Check size={13} className="text-emerald-500 shrink-0" />
                  <span>
                    Ready: <strong>{SOURCE_LABELS[addUrlPreview.sourceType]}</strong>
                    {addUrlPreview.startSec > 0 ? ` starting at ${formatTimecode(addUrlPreview.startSec)}` : ''}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] mr-1" style={{ color: 'var(--studio-ink-muted)' }}>
                  Quick ambient:
                </span>
                {AMBIENT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleAddAmbientPreset(preset.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium studio-smooth cursor-pointer hover:opacity-90"
                    style={{ borderColor: 'var(--studio-border)' }}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: preset.accentHex }}
                    />
                    <span className="capitalize">{preset.visualMode}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Up Next Queue List */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold">Up Next in Room</h2>
                <span className="text-xs font-mono-tabular" style={{ color: 'var(--studio-ink-muted)' }}>
                  {activeParty.queue.length} items
                </span>
              </div>

              {activeParty.queue.length === 0 ? (
                <div
                  className="rounded-xl border p-6 text-center text-xs"
                  style={{
                    backgroundColor: 'var(--studio-surface)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-ink-muted)',
                  }}
                >
                  Queue is empty. Paste a YouTube link or add an ambient visual above.
                </div>
              ) : (
                <div className="space-y-2">
                  {activeParty.queue.map((item, idx) => {
                    const selected = item.id === activeItem?.id;
                    const displayTitle = titleOverrides[item.id] || item.title;
                    const dur = durationOverrides[item.id] || item.durationSec;
                    const canRemove =
                      isHost || item.addedByHandle.toLowerCase() === currentUser.handle.toLowerCase();
                    return (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl border studio-smooth flex items-center gap-3"
                        style={{
                          backgroundColor: 'var(--studio-surface)',
                          borderColor: selected ? 'var(--studio-accent)' : 'var(--studio-border)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => handlePlayQueueItem(item)}
                          className="w-12 h-9 rounded-lg overflow-hidden shrink-0 flex items-center justify-center bg-[#121316] cursor-pointer"
                          aria-label={`Play ${displayTitle}`}
                        >
                          {item.thumbnailUrl && item.sourceType === 'youtube' ? (
                            <img
                              src={item.thumbnailUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span
                              className="w-3.5 h-3.5 rounded-full"
                              style={{ backgroundColor: item.accentHex || 'var(--studio-accent)' }}
                            />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handlePlayQueueItem(item)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="font-display text-sm font-semibold truncate">
                            {displayTitle}
                          </div>
                          <div
                            className="text-[11px] font-mono-tabular mt-0.5 truncate"
                            style={{ color: 'var(--studio-ink-muted)' }}
                          >
                            {SOURCE_LABELS[item.sourceType]} · @{item.addedByHandle}
                            {dur > 0 ? ` · ${formatTimecode(dur)}` : ''}
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          {selected ? (
                            <span
                              className="text-[11px] font-semibold px-2"
                              style={{ color: 'var(--studio-accent)' }}
                            >
                              Playing
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handlePlayQueueItem(item)}
                              className="px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer"
                              style={{ borderColor: 'var(--studio-border)' }}
                            >
                              Play
                            </button>
                          )}

                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                onDispatchEvent({
                                  type: 'queue_move',
                                  eventId: makeWatchEventId('qm'),
                                  roomCode: activeParty.code,
                                  itemId: item.id,
                                  direction: 'up',
                                  ts: Date.now(),
                                })
                              }
                              aria-label={`Move ${displayTitle} up`}
                              className="p-1.5 rounded-lg border cursor-pointer"
                              style={{ borderColor: 'var(--studio-border)' }}
                            >
                              <ArrowUp size={12} />
                            </button>
                          )}

                          {canRemove && (
                            <button
                              type="button"
                              onClick={() =>
                                onDispatchEvent({
                                  type: 'queue_remove',
                                  eventId: makeWatchEventId('qr'),
                                  roomCode: activeParty.code,
                                  itemId: item.id,
                                  byHandle: currentUser.handle,
                                  ts: Date.now(),
                                })
                              }
                              aria-label={`Remove ${displayTitle} from queue`}
                              className="p-1.5 rounded-lg border cursor-pointer hover:text-red-500"
                              style={{ borderColor: 'var(--studio-border)' }}
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Live Room Chat */}
          <div
            className="xl:col-span-4 rounded-2xl border flex flex-col h-[520px] xl:sticky xl:top-20 xl:h-[calc(100vh-7rem)] xl:max-h-[680px]"
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              <h2 className="font-display text-sm font-semibold">Room Chat</h2>
              <span
                className="text-xs font-mono-tabular"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                {messages.filter((m) => !m.isSystem).length} messages
              </span>
            </div>

            <div
              ref={chatScrollRef}
              className="flex-1 overflow-y-auto studio-scrollbar p-4 space-y-3"
            >
              {messages.length === 0 ? (
                <p
                  className="text-xs text-center py-8"
                  style={{ color: 'var(--studio-ink-muted)' }}
                >
                  Say hi to everyone in #{activeParty.code}.
                </p>
              ) : (
                messages.map((msg) =>
                  msg.isSystem ? (
                    <div
                      key={msg.id}
                      className="text-[11px] text-center py-0.5"
                      style={{ color: 'var(--studio-ink-muted)' }}
                    >
                      {msg.text}
                    </div>
                  ) : (
                    <div key={msg.id} className="text-sm">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">{msg.authorName}</span>
                        <span
                          className="font-mono-tabular"
                          style={{ color: 'var(--studio-ink-muted)' }}
                        >
                          {msg.createdAt}
                        </span>
                      </div>
                      {(msg.text || typeof msg.timestampTagSec === 'number') && (
                        <p
                          className="mt-0.5 text-[13px] leading-relaxed"
                          style={{ color: 'var(--studio-ink-muted)' }}
                        >
                          {typeof msg.timestampTagSec === 'number' && (
                            <button
                              type="button"
                              onClick={() => handleSeekCommit(msg.timestampTagSec!)}
                              className="inline-flex items-center gap-0.5 mr-1.5 px-1.5 py-0.5 rounded-md border text-[11px] font-mono-tabular cursor-pointer"
                              style={{
                                borderColor: 'var(--studio-border)',
                                color: 'var(--studio-accent)',
                              }}
                            >
                              <Clock size={10} />
                              {formatTimecode(msg.timestampTagSec)}
                            </button>
                          )}
                          {msg.text}
                        </p>
                      )}
                      {msg.stickerUrl && (
                        <img
                          src={msg.stickerUrl}
                          alt="Room chat cat sticker"
                          referrerPolicy="no-referrer"
                          className="mt-1 w-20 h-20 object-contain sticker-outline-safe block"
                        />
                      )}
                    </div>
                  )
                )
              )}
            </div>

            <form
              onSubmit={handleSend}
              className="relative p-3 border-t space-y-2"
              style={{ borderColor: 'var(--studio-border)' }}
            >
              {pickerOpen && (
                <div className="absolute bottom-full left-2 right-2 mb-2 z-20">
                  <StickerPicker
                    compact
                    selectedUrl={chatSticker}
                    onClose={() => setPickerOpen(false)}
                    onSelect={(s) => {
                      setChatSticker(s.url);
                      setPickerOpen(false);
                    }}
                  />
                </div>
              )}

              {(chatSticker || tagCurrentTime) && (
                <div className="flex flex-wrap items-center gap-2">
                  {chatSticker && (
                    <div
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-xl border"
                      style={{
                        backgroundColor: 'var(--studio-sticker-bg)',
                        borderColor: 'var(--studio-border)',
                      }}
                    >
                      <img
                        src={chatSticker}
                        alt="Selected sticker"
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => setChatSticker(undefined)}
                        aria-label="Remove room chat sticker"
                        className="p-0.5 text-[#181715]/70 hover:text-[#181715] cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  )}
                  {tagCurrentTime && (
                    <button
                      type="button"
                      onClick={() => setTagCurrentTime(false)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-mono-tabular cursor-pointer"
                      style={{
                        borderColor: 'var(--studio-accent)',
                        color: 'var(--studio-accent)',
                      }}
                    >
                      <Clock size={11} />
                      <span>@ {formatTimecode(elapsedSec)}</span>
                      <X size={11} />
                    </button>
                  )}
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPickerOpen((o) => !o)}
                  aria-label="Attach cat sticker to room chat"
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
                  onClick={() => setTagCurrentTime((t) => !t)}
                  aria-label="Tag current video timestamp"
                  title={`Tag @ ${formatTimecode(elapsedSec)}`}
                  className="p-2 rounded-xl border studio-smooth cursor-pointer shrink-0"
                  style={{
                    borderColor: tagCurrentTime ? 'var(--studio-accent)' : 'var(--studio-border)',
                    color: tagCurrentTime ? 'var(--studio-accent)' : 'inherit',
                  }}
                >
                  <Clock size={15} />
                </button>
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Message room..."
                  aria-label="Send Watch Together room chat message"
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl border text-sm bg-transparent focus:outline-none"
                  style={{ borderColor: 'var(--studio-border)' }}
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() && !chatSticker}
                  aria-label="Send message"
                  className="p-2.5 rounded-xl studio-smooth cursor-pointer disabled:opacity-40 shrink-0"
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: 'var(--studio-accent-ink)',
                  }}
                >
                  <Send size={15} />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
