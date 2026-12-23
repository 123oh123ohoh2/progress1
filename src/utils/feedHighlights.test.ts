import assert from 'node:assert/strict';
import test from 'node:test';
import { SEED_MAKERS, SEED_PINS } from '../data/seedData';
import type { MakerProfile } from '../types/studio';
import {
  buildFeedHighlights,
  distributeFeedMasonryColumns,
  filterHighlights,
  interleaveFeedItems,
} from './feedHighlights';

function makersMap(): Record<string, MakerProfile> {
  return Object.fromEntries(SEED_MAKERS.map((m) => [m.id, m]));
}

test('buildFeedHighlights produces stream, streak, and badge cards from maker data', () => {
  const highlights = buildFeedHighlights(makersMap(), (id) =>
    id === 'trop' ? 'Trop' : id
  );
  const kinds = new Set(highlights.map((h) => h.kind));
  assert.ok(kinds.has('stream'), 'should include a live stream highlight');
  assert.ok(kinds.has('streak'), 'should include a daily streak highlight');
  assert.ok(kinds.has('badge'), 'should include a badge reward highlight');
});

test('filterHighlights respects category tabs and search queries', () => {
  const makers = makersMap();
  const highlights = buildFeedHighlights(makers);

  const streamSearch = filterHighlights(highlights, makers, 'all', 'live stream');
  assert.ok(streamSearch.length >= 1);
  assert.ok(streamSearch.every((h) => h.kind === 'stream'));

  const streakSearch = filterHighlights(highlights, makers, 'all', 'streak');
  assert.ok(streakSearch.length >= 1);
  assert.ok(streakSearch.every((h) => h.kind === 'streak'));

  const badgeSearch = filterHighlights(highlights, makers, 'all', 'badge');
  assert.ok(badgeSearch.length >= 1);
  assert.ok(badgeSearch.every((h) => h.kind === 'badge'));

  const followingOnly = filterHighlights(highlights, makers, 'following', '');
  assert.ok(followingOnly.every((h) => makers[h.makerId]?.following));
});

test('interleaveFeedItems inserts highlights near preferred slots without losing pins', () => {
  const makers = makersMap();
  const highlights = buildFeedHighlights(makers);
  const mixed = interleaveFeedItems(SEED_PINS, highlights);

  assert.equal(mixed.length, SEED_PINS.length + highlights.length);
  const pinCount = mixed.filter((item) => item.kind === 'pin').length;
  const hlCount = mixed.filter((item) => item.kind === 'highlight').length;
  assert.equal(pinCount, SEED_PINS.length);
  assert.equal(hlCount, highlights.length);
});

test('distributeFeedMasonryColumns balances items across requested columns', () => {
  const makers = makersMap();
  const highlights = buildFeedHighlights(makers);
  const mixed = interleaveFeedItems(SEED_PINS, highlights);
  const cols = distributeFeedMasonryColumns(mixed, 4);

  assert.equal(cols.length, 4);
  const totalDistributed = cols.reduce((acc, col) => acc + col.length, 0);
  assert.equal(totalDistributed, mixed.length);
});
