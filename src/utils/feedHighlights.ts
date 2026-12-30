import { LIVE_EVENT } from '../data/seedData';
import type { FeedCategory, MakerProfile, ProgressPin } from '../types/studio';

export type FeedHighlightKind = 'stream' | 'streak' | 'badge';

export interface FeedHighlightItem {
  id: string;
  kind: FeedHighlightKind;
  title: string;
  subtitle: string;
  metaLine: string;
  makerId: string;
  category: Exclude<FeedCategory, 'all' | 'following'>;
  aspectWeight: number;
  baseLikes: number;
  streakDays?: number;
  badgeId?: string;
  badgeLabel?: string;
  viewerCount?: number;
  partyCode?: string;
  /** Preferred index inside the interleaved feed list */
  preferredSlot: number;
}

export type FeedGridItem =
  | { kind: 'pin'; id: string; pin: ProgressPin; weight: number }
  | { kind: 'highlight'; id: string; highlight: FeedHighlightItem; weight: number };

const ASPECT_HEIGHT_WEIGHTS: Record<ProgressPin['aspectRatio'], number> = {
  '3/4': 1.33,
  '4/5': 1.25,
  '1/1': 1.0,
  '4/3': 0.75,
  '16/10': 0.625,
};

function firstName(maker: MakerProfile): string {
  const trimmed = (maker.name || maker.handle || 'Maker').trim();
  return trimmed.split(/\s+/)[0] || trimmed;
}

export function buildFeedHighlights(
  makersById: Record<string, MakerProfile>,
  badgeLabelLookup?: (badgeId: string) => string | undefined,
  allowDemoFallback = true
): FeedHighlightItem[] {
  const makers = Object.values(makersById);
  const highlights: FeedHighlightItem[] = [];

  // 1. Live Stream card (strictly from real active watchActivity unless demo mode)
  const streamingMaker =
    makers.find((m) => m.watchActivity?.partyTitle) ??
    (allowDemoFallback
      ? makers.find((m) => m.handle === 'kaelen') ?? makers[0]
      : undefined);

  if (streamingMaker && (streamingMaker.watchActivity || allowDemoFallback)) {
    const activeWatch = streamingMaker.watchActivity;
    const title = activeWatch?.partyTitle || LIVE_EVENT.title;
    const watchingCount = makers.filter(
      (m) =>
        m.watchActivity?.partyCode &&
        activeWatch?.partyCode &&
        m.watchActivity.partyCode === activeWatch.partyCode
    ).length;
    const viewerCount = activeWatch
      ? Math.max(1, watchingCount)
      : LIVE_EVENT.attendees;
    highlights.push({
      id: `hl-stream-${activeWatch?.partyCode ?? 'live'}`,
      kind: 'stream',
      title,
      subtitle: activeWatch?.mediaTitle || 'Started a live stream',
      metaLine: `${firstName(streamingMaker)} is live · ${viewerCount} watching`,
      makerId: streamingMaker.id,
      category: 'creative',
      aspectWeight: 1.06,
      baseLikes: 64,
      viewerCount,
      partyCode: activeWatch?.partyCode,
      preferredSlot: 2,
    });
  }

  // 2. Daily Streak card (top streak maker, preferring online or high streak)
  const streakCandidates = [...makers]
    .filter((m) => typeof m.streakDays === 'number' && m.streakDays >= 7)
    .sort((a, b) => b.streakDays - a.streakDays);

  const topStreakMaker = streakCandidates[0];
  if (topStreakMaker) {
    highlights.push({
      id: `hl-streak-${topStreakMaker.id}`,
      kind: 'streak',
      title: `${topStreakMaker.streakDays}`,
      subtitle: `day streak · ${firstName(topStreakMaker)} keeps going`,
      metaLine: 'Daily streak milestone',
      makerId: topStreakMaker.id,
      category: 'development',
      aspectWeight: 0.78,
      baseLikes: 33 + Math.min(40, topStreakMaker.streakDays),
      streakDays: topStreakMaker.streakDays,
      preferredSlot: 3,
    });
  }

  // 3. Reward / Rare Badge card (pick a maker distinct from topStreakMaker when possible)
  const badgeCandidates = makers.filter(
    (m) => (m.displayBadge || (m.badges && m.badges.length > 0))
  );
  const badgeMaker =
    badgeCandidates.find((m) => m.id !== topStreakMaker?.id && m.id !== streamingMaker?.id) ??
    badgeCandidates.find((m) => m.id !== topStreakMaker?.id) ??
    badgeCandidates[0];

  if (badgeMaker) {
    const badgeId = badgeMaker.displayBadge || badgeMaker.badges?.[0] || 'verified';
    const label =
      badgeLabelLookup?.(badgeId) ||
      badgeId.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    highlights.push({
      id: `hl-badge-${badgeMaker.id}-${badgeId}`,
      kind: 'badge',
      title: label,
      subtitle: 'Rare community badge',
      metaLine: `${firstName(badgeMaker)} earned a reward`,
      makerId: badgeMaker.id,
      category: 'random',
      aspectWeight: 1.18,
      baseLikes: 120,
      badgeId,
      badgeLabel: label,
      preferredSlot: 6,
    });
  }

  // 4. Optional second streak card further down the feed if there's another strong streak
  const secondStreakMaker = streakCandidates.find(
    (m) => m.id !== topStreakMaker?.id && m.id !== badgeMaker?.id && m.streakDays >= 10
  );
  if (secondStreakMaker) {
    highlights.push({
      id: `hl-streak-${secondStreakMaker.id}`,
      kind: 'streak',
      title: `${secondStreakMaker.streakDays}`,
      subtitle: `day streak · ${firstName(secondStreakMaker)} keeps going`,
      metaLine: 'Daily streak milestone',
      makerId: secondStreakMaker.id,
      category: 'random',
      aspectWeight: 0.78,
      baseLikes: 28 + Math.min(35, secondStreakMaker.streakDays),
      streakDays: secondStreakMaker.streakDays,
      preferredSlot: 10,
    });
  }

  return highlights;
}

export function filterHighlights(
  highlights: FeedHighlightItem[],
  makersById: Record<string, MakerProfile>,
  category: FeedCategory,
  query: string
): FeedHighlightItem[] {
  const q = query.trim().toLowerCase();

  return highlights.filter((item) => {
    const maker = makersById[item.makerId];
    if (category === 'following') {
      if (!maker || !maker.following) return false;
    } else if (category !== 'all' && item.category !== category) {
      return false;
    }

    if (!q) return true;

    const haystack = [
      item.kind,
      item.title,
      item.subtitle,
      item.metaLine,
      item.badgeLabel ?? '',
      maker?.name ?? '',
      maker?.handle ?? '',
      item.kind === 'stream' ? 'live stream watch tv' : '',
      item.kind === 'streak' ? 'daily streak fire' : '',
      item.kind === 'badge' ? 'reward badge achievement' : '',
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}

export function interleaveFeedItems(
  pins: ProgressPin[],
  highlights: FeedHighlightItem[]
): FeedGridItem[] {
  const pinItems: FeedGridItem[] = pins.map((pin) => ({
    kind: 'pin',
    id: pin.id,
    pin,
    weight: ASPECT_HEIGHT_WEIGHTS[pin.aspectRatio] + 0.38,
  }));

  if (highlights.length === 0) return pinItems;

  const result = [...pinItems];
  const sorted = [...highlights].sort((a, b) => a.preferredSlot - b.preferredSlot);

  sorted.forEach((highlight, offset) => {
    const targetIdx = Math.min(result.length, Math.max(0, highlight.preferredSlot + offset * 0));
    result.splice(targetIdx, 0, {
      kind: 'highlight',
      id: highlight.id,
      highlight,
      weight: highlight.aspectWeight,
    });
  });

  return result;
}

export function distributeFeedMasonryColumns(
  items: FeedGridItem[],
  columnCount: number
): FeedGridItem[][] {
  const safeCols = Math.max(1, Math.min(5, Math.floor(columnCount)));
  const columns: FeedGridItem[][] = Array.from({ length: safeCols }, () => []);
  const heights = new Array<number>(safeCols).fill(0);

  for (const item of items) {
    let shortestIndex = 0;
    for (let i = 1; i < safeCols; i++) {
      if (heights[i] < heights[shortestIndex]) {
        shortestIndex = i;
      }
    }
    columns[shortestIndex].push(item);
    heights[shortestIndex] += item.weight;
  }

  return columns;
}
