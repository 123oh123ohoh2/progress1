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
