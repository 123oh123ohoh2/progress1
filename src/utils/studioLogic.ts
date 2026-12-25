import type { StickerCategory, StudioSticker } from '../data/stickers';
import type {
  CardDensityPreset,
  CardRadiusPreset,
  DirectThread,
  FeedCategory,
  MakerProfile,
  NotificationItem,
  ProgressPin,
  SavedBoard,
} from '../types/studio';

export function filterPins(
  pins: ProgressPin[],
  makersById: Record<string, MakerProfile>,
  category: FeedCategory,
  query: string
): ProgressPin[] {
  const normalizedQuery = query.trim().toLowerCase();

  return pins.filter((pin) => {
    if (category === 'following') {
      const author = makersById[pin.authorId];
      if (!author || !author.following) {
        return false;
      }
    } else if (category !== 'all' && pin.category !== category) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const author = makersById[pin.authorId];
    const haystack = [
      pin.title,
      pin.note,
      pin.category,
      ...pin.tags,
      author?.name ?? '',
      author?.handle ?? '',
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });
}

const ASPECT_HEIGHT_WEIGHTS: Record<ProgressPin['aspectRatio'], number> = {
  '3/4': 1.33,
  '4/5': 1.25,
  '1/1': 1.0,
  '4/3': 0.75,
  '16/10': 0.625,
};

export function distributeMasonryColumns(
  pins: ProgressPin[],
  columnCount: number
): ProgressPin[][] {
  const safeCols = Math.max(1, Math.min(5, Math.floor(columnCount)));
  const columns: ProgressPin[][] = Array.from({ length: safeCols }, () => []);
  const heights = new Array<number>(safeCols).fill(0);

  for (const pin of pins) {
    let shortestIndex = 0;
    for (let i = 1; i < safeCols; i++) {
      if (heights[i] < heights[shortestIndex]) {
        shortestIndex = i;
      }
    }
    columns[shortestIndex].push(pin);
    // Estimate visual height + card footer allowance
    heights[shortestIndex] += ASPECT_HEIGHT_WEIGHTS[pin.aspectRatio] + 0.38;
  }

  return columns;
}

export function togglePinSavedInBoard(
  boards: SavedBoard[],
  boardId: string,
  pinId: string
): { boards: SavedBoard[]; added: boolean } {
  let added = false;
  const updated = boards.map((board) => {
    if (board.id !== boardId) return board;
    const exists = board.pinIds.includes(pinId);
    if (exists) {
      return {
        ...board,
        pinIds: board.pinIds.filter((id) => id !== pinId),
        updatedAt: 'just now',
      };
    }
    added = true;
    return {
      ...board,
      pinIds: [pinId, ...board.pinIds],
      updatedAt: 'just now',
    };
  });

  return { boards: updated, added };
}

export function isPinSavedAnywhere(boards: SavedBoard[], pinId: string): boolean {
  return boards.some((board) => board.pinIds.includes(pinId));
}

export function countUnreadNotifications(items: NotificationItem[]): number {
  return items.reduce((acc, item) => acc + (item.read ? 0 : 1), 0);
}

export function countUnreadDirectMessages(threads: DirectThread[]): number {
  return threads.reduce((acc, thread) => acc + thread.unreadCount, 0);
}

export function formatTimecode(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getCardRadiusClass(preset: CardRadiusPreset): string {
  switch (preset) {
    case 'sharp':
      return 'rounded-md';
    case 'round':
      return 'rounded-3xl';
    case 'soft':
    default:
      return 'rounded-2xl';
  }
}

export function getMasonryGapClass(density: CardDensityPreset): string {
  return density === 'compact' ? 'gap-3.5' : 'gap-5';
}

export function filterStickers(
  stickers: StudioSticker[],
  category: StickerCategory,
  query: string
): StudioSticker[] {
  const q = query.trim().toLowerCase();
  return stickers.filter((s) => {
    if (category !== 'all' && s.category !== category) {
      return false;
    }
    if (!q) return true;
    const haystack = [s.label, s.id, ...s.keywords].join(' ').toLowerCase();
    return haystack.includes(q);
  });
}

export function splitOnlineAndOfflineMakers(makers: MakerProfile[]): {
  online: MakerProfile[];
  offline: MakerProfile[];
} {
  const online: MakerProfile[] = [];
  const offline: MakerProfile[] = [];

  for (const maker of makers) {
    if (maker.online) {
      online.push(maker);
    } else {
      offline.push(maker);
    }
  }

  return { online, offline };
}

export type OnlineRailActivityKind = 'call' | 'watch' | 'spotify' | 'roblox';

export type OnlineRailDisplay =
  | {
      mode: 'mood';
      moodLabel: string;
      stickerUrl?: string;
      activityKind?: OnlineRailActivityKind;
      tooltip: string;
    }
  | {
      mode: 'activity';
      activityKind: OnlineRailActivityKind;
      label: string;
      trailingStatus?: string;
      tooltip: string;
    }
  | {
      mode: 'status';
      label: string;
    };

export function resolveOnlineRailDisplay(maker: MakerProfile): OnlineRailDisplay {
  const rawStatus = (maker.statusText ?? '').trim();
  const statusLower = rawStatus.toLowerCase();
  const isIdle =
    maker.presenceState === 'idle' ||
    statusLower === 'idle' ||
    statusLower === 'away';
  const isGenericStatus =
    !rawStatus ||
    statusLower === 'offline' ||
    statusLower === 'online' ||
    statusLower === 'active now' ||
    statusLower === 'idle' ||
    statusLower === 'away';
  const customPlainStatus = isGenericStatus ? '' : rawStatus;
  const fallbackStatus = isIdle ? 'idle' : customPlainStatus || 'active now';

  const isListening = Boolean(
    maker.listeningActivity?.isPlaying && maker.listeningActivity.trackName
  );
  const watch = maker.watchActivity;
  const isWatching = !isListening && Boolean(watch && watch.partyCode);
  const call = maker.callActivity;
  const isInCall = !isListening && !isWatching && Boolean(call && call.callId);
  const roblox = maker.robloxActivity;
  const isRobloxActive =
    !isListening &&
    !isWatching &&
    !isInCall &&
    Boolean(roblox && (roblox.state === 'in_game' || roblox.state === 'in_studio'));

  const activity =
    isListening && maker.listeningActivity
      ? {
          kind: 'spotify' as const,
          label: maker.listeningActivity.trackName,
          tooltip: `Listening to ${maker.listeningActivity.trackName}${
            maker.listeningActivity.artistNames
              ? ` by ${maker.listeningActivity.artistNames}`
              : ''
          } on Spotify`,
        }
      : isWatching && watch
      ? {
          kind: 'watch' as const,
          label: watch.mediaTitle || watch.partyTitle,
          tooltip: watch.mediaTitle
            ? `Watching "${watch.mediaTitle}" in ${watch.partyTitle}`
            : `In Watch Party: ${watch.partyTitle}`,
        }
      : isInCall && call
      ? {
          kind: 'call' as const,
          label: call.label,
          tooltip: call.isScreenSharing
            ? `Sharing screen in ${call.label}`
            : call.isVideo
            ? `In video call: ${call.label}`
            : `In voice call: ${call.label}`,
        }
      : isRobloxActive
      ? {
          kind: 'roblox' as const,
          label: roblox?.gameName
            ? roblox.gameName
            : roblox?.state === 'in_studio'
            ? 'Roblox Studio'
            : 'Playing Roblox',
          tooltip:
            roblox?.inlineLabel ||
            (roblox?.gameName
              ? roblox.gameName
              : roblox?.state === 'in_studio'
              ? 'Roblox Studio'
              : 'Playing Roblox'),
        }
      : null;

  const hasMood = Boolean(
    maker.online &&
      maker.customMood &&
      (maker.customMood.text || maker.customMood.stickerUrl)
  );

  if (hasMood && maker.customMood) {
    const moodLabel = maker.customMood.text || 'Mood';
    return {
      mode: 'mood',
      moodLabel,
      stickerUrl: maker.customMood.stickerUrl,
      activityKind: activity?.kind,
      tooltip: activity ? `${moodLabel} · ${activity.tooltip}` : moodLabel,
    };
  }

  if (activity) {
    return {
      mode: 'activity',
      activityKind: activity.kind,
      label: activity.label,
      trailingStatus: customPlainStatus || undefined,
      tooltip: customPlainStatus
        ? `${activity.tooltip} · ${customPlainStatus}`
        : activity.tooltip,
    };
  }

  return {
    mode: 'status',
    label: fallbackStatus,
  };
}

export type RelationshipStatus =
  | 'self'
  | 'friends'
  | 'following'
  | 'follows_you'
  | 'none';

function normalizeHandleKey(handle: string | null | undefined): string {
  return (handle ?? '').trim().replace(/^@/, '').toLowerCase();
}

function handleListIncludes(
  list: string[] | null | undefined,
  targetHandle: string | null | undefined
): boolean {
  const needle = normalizeHandleKey(targetHandle);
  if (!needle || !Array.isArray(list)) return false;
  return list.some((entry) => normalizeHandleKey(entry) === needle);
}

/**
 * Two users are considered friends when they mutually follow each other.
 */
export function areMutualFriends(
  a: MakerProfile | null | undefined,
  b: MakerProfile | null | undefined
): boolean {
  if (!a || !b) return false;
  const aKey = normalizeHandleKey(a.handle);
  const bKey = normalizeHandleKey(b.handle);
  if (!aKey || !bKey || aKey === bKey) return false;

  const aFollowsB =
    handleListIncludes(a.followingHandles, b.handle) ||
    handleListIncludes(b.followers, a.handle);
  const bFollowsA =
    handleListIncludes(b.followingHandles, a.handle) ||
    handleListIncludes(a.followers, b.handle);

  return aFollowsB && bFollowsA;
}

export function getRelationshipStatus(
  currentUser: MakerProfile | null | undefined,
  other: MakerProfile | null | undefined
): RelationshipStatus {
  if (!other) return 'none';
  if (
    currentUser &&
    (currentUser.id === other.id ||
      normalizeHandleKey(currentUser.handle) === normalizeHandleKey(other.handle))
  ) {
    return 'self';
  }

  const iFollowThem =
    Boolean(other.following) ||
    handleListIncludes(currentUser?.followingHandles, other.handle) ||
    handleListIncludes(other.followers, currentUser?.handle);

  const theyFollowMe =
    handleListIncludes(currentUser?.followers, other.handle) ||
    handleListIncludes(other.followingHandles, currentUser?.handle);

  if (iFollowThem && theyFollowMe) return 'friends';
  if (iFollowThem) return 'following';
  if (theyFollowMe) return 'follows_you';
  return 'none';
}

export function getMutualFriendsHandles(
  user: MakerProfile | null | undefined,
  makersById?: Record<string, MakerProfile>
): string[] {
  if (!user) return [];
  const selfKey = normalizeHandleKey(user.handle);
  if (!selfKey) return [];

  const candidateMap = new Map<string, string>();
  const addCandidate = (raw: string | null | undefined) => {
    const clean = (raw ?? '').trim().replace(/^@/, '');
    const key = clean.toLowerCase();
    if (!key || key === selfKey) return;
    if (!candidateMap.has(key)) {
      candidateMap.set(key, clean);
    }
  };

  for (const h of user.followingHandles ?? []) addCandidate(h);
  for (const h of user.followers ?? []) addCandidate(h);
  if (makersById) {
    for (const m of Object.values(makersById)) {
      addCandidate(m.handle);
    }
  }

  const lookupByHandle = new Map<string, MakerProfile>();
  if (makersById) {
    for (const m of Object.values(makersById)) {
      const k = normalizeHandleKey(m.handle);
      if (k && !lookupByHandle.has(k)) {
        lookupByHandle.set(k, m);
      }
    }
  }

  const friends: string[] = [];
  for (const [key, displayHandle] of candidateMap.entries()) {
    const other = lookupByHandle.get(key);
    const userFollowsOther =
      handleListIncludes(user.followingHandles, key) ||
      Boolean(other && handleListIncludes(other.followers, user.handle));
    const otherFollowsUser =
      handleListIncludes(user.followers, key) ||
      Boolean(other && handleListIncludes(other.followingHandles, user.handle));
    if (userFollowsOther && otherFollowsUser) {
      friends.push(other?.handle || displayHandle);
    }
  }

  return friends;
}

export function sortMakersFriendsFirst(
  makers: MakerProfile[],
  currentUser: MakerProfile | null | undefined
): MakerProfile[] {
  if (!currentUser) return makers;
  const friends: MakerProfile[] = [];
  const others: MakerProfile[] = [];
  for (const maker of makers) {
    if (getRelationshipStatus(currentUser, maker) === 'friends') {
      friends.push(maker);
    } else {
      others.push(maker);
    }
  }
  return [...friends, ...others];
}
