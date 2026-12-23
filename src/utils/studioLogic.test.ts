import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countUnreadDirectMessages,
  countUnreadNotifications,
  distributeMasonryColumns,
  filterPins,
  filterStickers,
  formatTimecode,
  isPinSavedAnywhere,
  resolveOnlineRailDisplay,
  splitOnlineAndOfflineMakers,
  togglePinSavedInBoard,
} from './studioLogic';
import { STUDIO_STICKERS } from '../data/stickers';
import type {
  DirectThread,
  MakerProfile,
  NotificationItem,
  ProgressPin,
  SavedBoard,
} from '../types/studio';

const sampleMakers: Record<string, MakerProfile> = {
  m1: {
    id: 'm1',
    name: 'Kaelen Sato',
    handle: 'kaelen',
    avatarColor: '#D9482B',
    avatarInitials: 'KS',
    role: 'Systems Designer',
    bio: 'Building tactile tools.',
    streakDays: 21,
    online: true,
    statusText: 'tuning shaders',
    following: true,
  },
  m2: {
    id: 'm2',
    name: 'Nadia Lindqvist',
    handle: 'nadia',
    avatarColor: '#2563EB',
    avatarInitials: 'NL',
    role: 'Type Researcher',
    bio: 'Risograph & grid systems.',
    streakDays: 9,
    online: false,
    statusText: 'offline',
    following: false,
  },
};

const samplePins: ProgressPin[] = [
  {
    id: 'p1',
    title: 'Split Aluminum Keyboard PCB',
    note: 'Soldered hot-swap sockets and tuned stabilizers.',
    category: 'development',
    authorId: 'm1',
    createdAt: '2h ago',
    timestampMs: 1000,
    visualType: 'image',
    aspectRatio: '4/3',
    likes: 12,
    likedByMe: false,
    saves: 4,
    comments: [],
    tags: ['hardware', 'pcb'],
  },
  {
    id: 'p2',
    title: 'Swiss Risograph Poster Grid',
    note: 'Tested vermilion ink density on 250gsm cotton.',
    category: 'creative',
    authorId: 'm2',
    createdAt: '5h ago',
    timestampMs: 500,
    visualType: 'image',
    aspectRatio: '3/4',
    likes: 28,
    likedByMe: true,
    saves: 9,
    comments: [],
    tags: ['print', 'typography'],
  },
];

test('filterPins filters by category, following, and search query', () => {
  assert.equal(filterPins(samplePins, sampleMakers, 'all', '').length, 2);
  assert.equal(filterPins(samplePins, sampleMakers, 'following', '').length, 1);
  assert.equal(filterPins(samplePins, sampleMakers, 'creative', '').length, 1);
  assert.equal(filterPins(samplePins, sampleMakers, 'all', 'risograph')[0].id, 'p2');
  assert.equal(filterPins(samplePins, sampleMakers, 'all', 'kaelen')[0].id, 'p1');
});

test('distributeMasonryColumns balances pins across requested column count', () => {
  const fourMore: ProgressPin[] = [
    ...samplePins,
    { ...samplePins[0], id: 'p3', aspectRatio: '1/1' },
    { ...samplePins[1], id: 'p4', aspectRatio: '4/3' },
    { ...samplePins[0], id: 'p5', aspectRatio: '3/4' },
  ];
  const cols = distributeMasonryColumns(fourMore, 3);
  assert.equal(cols.length, 3);
  const totalDistributed = cols.reduce((sum, col) => sum + col.length, 0);
  assert.equal(totalDistributed, 5);
});

test('togglePinSavedInBoard adds and removes pin cleanly', () => {
  const boards: SavedBoard[] = [
    { id: 'b1', name: 'Hardware', description: '', pinIds: [], updatedAt: '1d ago' },
  ];
  const first = togglePinSavedInBoard(boards, 'b1', 'p1');
  assert.equal(first.added, true);
  assert.equal(isPinSavedAnywhere(first.boards, 'p1'), true);

  const second = togglePinSavedInBoard(first.boards, 'b1', 'p1');
  assert.equal(second.added, false);
  assert.equal(isPinSavedAnywhere(second.boards, 'p1'), false);
});

test('unread counters and timecode formatting work deterministically', () => {
  const notifs: NotificationItem[] = [
    { id: 'n1', type: 'like', actorId: 'm1', message: 'liked your pin', createdAt: '1m', read: false },
    { id: 'n2', type: 'save', actorId: 'm2', message: 'saved your pin', createdAt: '3m', read: true },
  ];
  assert.equal(countUnreadNotifications(notifs), 1);

  const threads: DirectThread[] = [
    { id: 't1', participantId: 'm1', unreadCount: 2, messages: [] },
    { id: 't2', participantId: 'm2', unreadCount: 0, messages: [] },
  ];
  assert.equal(countUnreadDirectMessages(threads), 2);
  assert.equal(formatTimecode(125), '02:05');
});

test('splitOnlineAndOfflineMakers separates active users cleanly', () => {
  const { online, offline } = splitOnlineAndOfflineMakers(Object.values(sampleMakers));
  assert.equal(online.length, 1);
  assert.equal(offline.length, 1);
  assert.equal(online[0].id, 'm1');
});

test('STUDIO_STICKERS contains all 45 distinct stickers and filterStickers filters accurately', () => {
  assert.equal(STUDIO_STICKERS.length, 45);
  const uniqueUrls = new Set(STUDIO_STICKERS.map((s) => s.url));
  assert.equal(uniqueUrls.size, 45);

  const sharks = filterStickers(STUDIO_STICKERS, 'all', 'shark');
  assert.ok(sharks.some((s) => s.id === 'sharkcat'));

  const cozyOnly = filterStickers(STUDIO_STICKERS, 'cozy', '');
  assert.ok(cozyOnly.length > 0);
  assert.ok(cozyOnly.every((s) => s.category === 'cozy'));
});

test('resolveOnlineRailDisplay orders mood, activity, and plain-text status cleanly', () => {
  const base: MakerProfile = { ...sampleMakers.m1, statusText: 'online' };

  // 1. Custom mood + listening -> mood with activity icon (icon rendered first in rail)
  const moodAndSpotify = resolveOnlineRailDisplay({
    ...base,
    customMood: { text: 'late night vibes', updatedAt: 100 },
    listeningActivity: { isPlaying: true, trackName: 'Midnight City', artistNames: 'M83' },
  });
  assert.equal(moodAndSpotify.mode, 'mood');
  if (moodAndSpotify.mode === 'mood') {
    assert.equal(moodAndSpotify.moodLabel, 'late night vibes');
    assert.equal(moodAndSpotify.activityKind, 'spotify');
  }

  // 2. Activity with generic status -> activity only
  const watchOnly = resolveOnlineRailDisplay({
    ...base,
    statusText: 'active now',
    watchActivity: { partyCode: 'studio-lounge', partyTitle: 'Studio Lounge', isPlaying: false },
  });
  assert.equal(watchOnly.mode, 'activity');
  if (watchOnly.mode === 'activity') {
    assert.equal(watchOnly.activityKind, 'watch');
    assert.equal(watchOnly.label, 'Studio Lounge');
    assert.equal(watchOnly.trailingStatus, undefined);
  }

  // 3. Activity + plain text status -> status with activity
  const watchWithStatus = resolveOnlineRailDisplay({
    ...base,
    statusText: 'eating ramen',
    watchActivity: { partyCode: 'studio-lounge', partyTitle: 'Studio Lounge', isPlaying: true },
  });
  assert.equal(watchWithStatus.mode, 'activity');
  if (watchWithStatus.mode === 'activity') {
    assert.equal(watchWithStatus.activityKind, 'watch');
    assert.equal(watchWithStatus.label, 'Studio Lounge');
    assert.equal(watchWithStatus.trailingStatus, 'eating ramen');
  }

  // 4. Plain status only
  const statusOnly = resolveOnlineRailDisplay({
    ...base,
    statusText: 'idle',
    presenceState: 'idle',
  });
  assert.deepEqual(statusOnly, { mode: 'status', label: 'idle' });
});

