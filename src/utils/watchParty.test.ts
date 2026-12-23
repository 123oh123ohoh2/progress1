import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyWatchEventToParty,
  buildSafeYouTubeEmbedUrl,
  computeSyncedElapsed,
  decodeWatchEvent,
  encodeWatchEvent,
  encodeWatchInvite,
  extractWatchInviteFromText,
  getNextQueueItem,
  normalizeRoomCode,
  parseWatchMediaUrl,
  pruneStaleParticipants,
  reconcilePresenceEvent,
  resolvePresenceEventTimestamp,
  sanitizeQueueItemForSync,
  seedSessionsToDefaultParty,
} from './watchParty';
import type { WatchQueueItem } from '../types/studio';

test('parseWatchMediaUrl parses standard YouTube URLs and start time', () => {
  const watch = parseWatchMediaUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s');
  assert.equal(watch.ok, true);
  if (watch.ok && watch.sourceType === 'youtube') {
    assert.equal(watch.youtubeId, 'dQw4w9WgXcQ');
    assert.equal(watch.startSec, 90);
    assert.equal(watch.thumbnailUrl, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  }

  const short = parseWatchMediaUrl('https://youtu.be/dQw4w9WgXcQ?t=45');
  assert.equal(short.ok, true);
  if (short.ok && short.sourceType === 'youtube') {
    assert.equal(short.youtubeId, 'dQw4w9WgXcQ');
    assert.equal(short.startSec, 45);
  }

  const shorts = parseWatchMediaUrl('https://youtube.com/shorts/dQw4w9WgXcQ');
  assert.equal(shorts.ok, true);
  if (shorts.ok && shorts.sourceType === 'youtube') {
    assert.equal(shorts.youtubeId, 'dQw4w9WgXcQ');
  }
});

test('parseWatchMediaUrl parses direct video URLs and blocks unsafe schemes', () => {
  const mp4 = parseWatchMediaUrl('https://example.com/videos/demo-clip.mp4?token=abc');
  assert.equal(mp4.ok, true);
  if (mp4.ok && mp4.sourceType === 'video') {
    assert.equal(mp4.suggestedTitle, 'demo clip');
  }

  const jsUrl = parseWatchMediaUrl('javascript:alert(1)');
  assert.equal(jsUrl.ok, false);

  const dataUrl = parseWatchMediaUrl('data:text/html,<script>alert(1)</script>');
  assert.equal(dataUrl.ok, false);

  const badYt = parseWatchMediaUrl('https://www.youtube.com/watch?v=short');
  assert.equal(badYt.ok, false);

  assert.equal(buildSafeYouTubeEmbedUrl('bad/id'), null);
  assert.match(buildSafeYouTubeEmbedUrl('dQw4w9WgXcQ', 12) || '', /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
});

test('normalizeRoomCode strips unsafe characters and normalizes slugs', () => {
  assert.equal(normalizeRoomCode('  Late Night!! #42  '), 'late-night-42');
  assert.equal(normalizeRoomCode('ABC---DEF'), 'abc-def');
  assert.equal(normalizeRoomCode(''), '');
});

test('watch protocol codec round-trips cleanly and rejects regular chat', () => {
  const encoded = encodeWatchEvent({
    type: 'react',
    eventId: 'evt-1',
    roomCode: 'studio-lounge',
    byHandle: 'kaelen',
    emoji: '🔥',
    ts: 123456,
  });
  const decoded = decodeWatchEvent(encoded);
  assert.deepEqual(decoded, {
    type: 'react',
    eventId: 'evt-1',
    roomCode: 'studio-lounge',
    byHandle: 'kaelen',
    emoji: '🔥',
    ts: 123456,
  });
  assert.equal(decodeWatchEvent('hello everyone!'), null);
  assert.equal(decodeWatchEvent('[[wt:v1]]{broken'), null);
});

test('applyWatchEventToParty is idempotent and enforces Last-Write-Wins playback', () => {
  const party = seedSessionsToDefaultParty([
    {
      id: 'ws-1',
      title: 'Synth',
      hostName: 'Kaelen',
      hostHandle: 'kaelen',
      category: 'Visuals & Audio',
      durationSec: 200,
      visualMode: 'terrain',
      accentHex: '#E2B714',
    },
  ]);
  party.playback.updatedAt = 1700000000000;

  const newItem: WatchQueueItem = {
    id: 'q-99',
    title: 'Shader Clip',
    sourceType: 'youtube',
    youtubeId: 'dQw4w9WgXcQ',
    sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    durationSec: 180,
    addedByHandle: 'maya',
    addedByName: 'Maya',
    addedAt: 2000,
  };

  // Duplicate queue_add should not create two entries
  const once = applyWatchEventToParty(party, {
    type: 'queue_add',
    eventId: 'e1',
    roomCode: party.code,
    item: newItem,
    ts: 1700000005000,
  });
  const twice = applyWatchEventToParty(once, {
    type: 'queue_add',
    eventId: 'e1',
    roomCode: party.code,
    item: newItem,
    ts: 1700000005000,
  });
  assert.equal(twice.queue.length, 2);

  // Newer playback wins, older playback is ignored
  const newer = applyWatchEventToParty(twice, {
    type: 'playback',
    eventId: 'e2',
    roomCode: party.code,
    playback: {
      currentItemId: 'q-99',
      isPlaying: false,
      elapsedSec: 55,
      updatedAt: 1700000010000,
      updatedByHandle: 'maya',
    },
    ts: 1700000010000,
  });
  const stale = applyWatchEventToParty(newer, {
    type: 'playback',
    eventId: 'e3',
    roomCode: party.code,
    playback: {
      currentItemId: 'ws-1',
      isPlaying: true,
      elapsedSec: 3,
      updatedAt: 1700000008000,
      updatedByHandle: 'kaelen',
    },
    ts: 1700000008000,
  });
  assert.equal(stale.playback.currentItemId, 'q-99');
  assert.equal(stale.playback.elapsedSec, 55);
  assert.equal(stale.playback.isPlaying, false);

  // Removing current item advances safely to fallback
  const removed = applyWatchEventToParty(stale, {
    type: 'queue_remove',
    eventId: 'e4',
    roomCode: party.code,
    itemId: 'q-99',
    byHandle: 'kaelen',
    ts: 1700000012000,
  });
  assert.equal(removed.queue.length, 1);
  assert.equal(removed.playback.currentItemId, 'ws-1');
});

test('computeSyncedElapsed and getNextQueueItem behave accurately', () => {
  const playingElapsed = computeSyncedElapsed(
    {
      currentItemId: 'a',
      isPlaying: true,
      elapsedSec: 10,
      updatedAt: 10000,
      updatedByHandle: 'me',
    },
    100,
    15500
  );
  assert.equal(playingElapsed, 15.5);

  const pausedElapsed = computeSyncedElapsed(
    {
      currentItemId: 'a',
      isPlaying: false,
      elapsedSec: 10,
      updatedAt: 10000,
      updatedByHandle: 'me',
    },
    100,
    99999
  );
  assert.equal(pausedElapsed, 10);

  const q: WatchQueueItem[] = [
    { id: '1', title: 'One', sourceType: 'ambient', visualMode: 'terrain', durationSec: 60, addedByHandle: 'a', addedByName: 'A', addedAt: 1 },
    { id: '2', title: 'Two', sourceType: 'ambient', visualMode: 'lattice', durationSec: 60, addedByHandle: 'a', addedByName: 'A', addedAt: 2 },
  ];
  assert.equal(getNextQueueItem(q, '1')?.id, '2');
  assert.equal(getNextQueueItem(q, '2'), null);

  assert.equal(
    sanitizeQueueItemForSync({
      id: 'bad',
      title: 'Bad',
      sourceType: 'video',
      sourceUrl: 'javascript:alert(1)',
      durationSec: 10,
      addedByHandle: 'x',
      addedByName: 'X',
      addedAt: 1,
    }),
    null
  );
});

test('encodeWatchInvite and extractWatchInviteFromText round-trip safely', () => {
  const wire = encodeWatchInvite({
    partyCode: 'Studio Lounge!!',
    partyTitle: 'Studio Lounge',
    category: 'Visuals & Audio',
    mediaTitle: 'Ambient Synth Live',
    sourceType: 'youtube',
    thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    hostHandle: 'kaelen',
    viewerCount: 4,
  });

  const parsed = extractWatchInviteFromText(wire);
  assert.equal(parsed.cleanText, '');
  assert.deepEqual(parsed.watchInvite, {
    partyCode: 'studio-lounge',
    partyTitle: 'Studio Lounge',
    category: 'Visuals & Audio',
    mediaTitle: 'Ambient Synth Live',
    sourceType: 'youtube',
    thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    hostHandle: 'kaelen',
    viewerCount: 4,
  });

  const unsafeWire = encodeWatchInvite({
    partyCode: 'test-room',
    partyTitle: 'Test',
    thumbnailUrl: 'javascript:alert(1)',
  });
  const parsedUnsafe = extractWatchInviteFromText(unsafeWire);
  assert.equal(parsedUnsafe.watchInvite?.thumbnailUrl, undefined);

  const plain = extractWatchInviteFromText('just a regular message');
  assert.equal(plain.cleanText, 'just a regular message');
  assert.equal(plain.watchInvite, undefined);
});

test('reconcilePresenceEvent hydrates fresh history joins and ignores expired ones', () => {
  const nowMs = 1_700_000_100_000;
  const freshJoin = {
    type: 'presence' as const,
    eventId: 'pr-1',
    roomCode: 'studio-lounge',
    participant: { id: 'u2', name: 'Mina', handle: 'Mina', lastSeenAt: nowMs - 20_000 },
    leaving: false,
    ts: nowMs - 20_000,
  };
  const expiredJoin = {
    type: 'presence' as const,
    eventId: 'pr-2',
    roomCode: 'studio-lounge',
    participant: { id: 'u3', name: 'Kai', handle: 'kai', lastSeenAt: nowMs - 120_000 },
    leaving: false,
    ts: nowMs - 120_000,
  };

  const r1 = reconcilePresenceEvent([], {}, freshJoin, { source: 'history', nowMs });
  assert.equal(r1.list.length, 1);
  assert.equal(r1.list[0].handle, 'Mina');
  assert.equal(r1.list[0].lastSeenAt, nowMs - 20_000);

  const r2 = reconcilePresenceEvent(r1.list, r1.lastTsByHandle, expiredJoin, {
    source: 'history',
    nowMs,
  });
  assert.equal(r2.list.length, 1);
  assert.equal(r2.list[0].handle, 'Mina');
});

test('reconcilePresenceEvent prevents older join from resurrecting a departed viewer', () => {
  const nowMs = 1_700_000_200_000;
  const leaveEvent = {
    type: 'presence' as const,
    eventId: 'pr-leave',
    roomCode: 'studio-lounge',
    participant: { id: 'u2', name: 'Mina', handle: 'mina', lastSeenAt: nowMs - 5_000 },
    leaving: true,
    ts: nowMs - 5_000,
  };
  const olderJoinEvent = {
    type: 'presence' as const,
    eventId: 'pr-join-old',
    roomCode: 'studio-lounge',
    participant: { id: 'u2', name: 'Mina', handle: 'MINA', lastSeenAt: nowMs - 15_000 },
    leaving: false,
    ts: nowMs - 15_000,
  };

  const afterLeave = reconcilePresenceEvent([], {}, leaveEvent, { source: 'history', nowMs });
  assert.equal(afterLeave.list.length, 0);

  const afterOlderJoin = reconcilePresenceEvent(
    afterLeave.list,
    afterLeave.lastTsByHandle,
    olderJoinEvent,
    { source: 'history', nowMs }
  );
  assert.equal(afterOlderJoin.list.length, 0);

  // Newer join brings them right back
  const newerJoin = {
    ...olderJoinEvent,
    eventId: 'pr-join-new',
    ts: nowMs - 1_000,
    participant: { ...olderJoinEvent.participant, lastSeenAt: nowMs - 1_000 },
  };
  const afterRejoin = reconcilePresenceEvent(
    afterOlderJoin.list,
    afterOlderJoin.lastTsByHandle,
    newerJoin,
    { source: 'history', nowMs }
  );
  assert.equal(afterRejoin.list.length, 1);
});

test('reconcilePresenceEvent prefers server message time and prunes stale participants', () => {
  const nowMs = Date.parse('2026-12-23T17:00:00.000Z');
  const skewedClientTs = nowMs - 500_000; // client clock 8+ min behind
  const serverIso = '2026-12-23T16:59:45.000Z';

  assert.equal(
    resolvePresenceEventTimestamp(skewedClientTs, serverIso, nowMs),
    Date.parse(serverIso)
  );

  const res = reconcilePresenceEvent(
    [],
    {},
    {
      type: 'presence',
      eventId: 'pr-srv',
      roomCode: 'studio-lounge',
      participant: { id: 'u9', name: 'Devon', handle: 'devon', lastSeenAt: skewedClientTs },
      leaving: false,
      ts: skewedClientTs,
    },
    { source: 'history', nowMs, messageTimeIso: serverIso }
  );
  assert.equal(res.list.length, 1);
  assert.equal(res.list[0].lastSeenAt, Date.parse(serverIso));

  const pruned = pruneStaleParticipants(
    [
      { id: '1', name: 'Old', handle: 'old', lastSeenAt: nowMs - 95_000 },
      { id: '2', name: 'Fresh', handle: 'fresh', lastSeenAt: nowMs - 10_000 },
    ],
    nowMs,
    90_000
  );
  assert.equal(pruned.length, 1);
  assert.equal(pruned[0].handle, 'fresh');
});

