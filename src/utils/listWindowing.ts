import type { ProgressPin } from '../types/studio';

export const FEED_PAGE_SIZE = 24;

export function getNextVisibleCount(
  currentCount: number,
  totalCount: number,
  step = FEED_PAGE_SIZE
): number {
  if (totalCount <= 0) return 0;
  return Math.min(totalCount, Math.max(step, currentCount + step));
}

export interface TopicSummary {
  tag: string;
  count: number;
}

const IGNORED_TOPICS = new Set(['all', 'following', 'progress']);

export function normalizeTopicTag(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
}

export function extractTrendingTopics(
  pins: ProgressPin[],
  limit = 10
): TopicSummary[] {
  const counts = new Map<string, number>();

  for (const pin of pins) {
    const seenOnPin = new Set<string>();
    for (const rawTag of pin.tags ?? []) {
      const clean = normalizeTopicTag(rawTag);
      if (!clean || clean.length < 2 || IGNORED_TOPICS.has(clean)) continue;
      if (seenOnPin.has(clean)) continue;
      seenOnPin.add(clean);
      counts.set(clean, (counts.get(clean) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.tag.localeCompare(b.tag);
    })
    .slice(0, limit);
}

export function filterPinsByTopic(
  pins: ProgressPin[],
  topicTag: string | null
): ProgressPin[] {
  const needle = topicTag ? normalizeTopicTag(topicTag) : '';
  if (!needle) return pins;

  return pins.filter((pin) =>
    (pin.tags ?? []).some((t) => normalizeTopicTag(t) === needle)
  );
}
