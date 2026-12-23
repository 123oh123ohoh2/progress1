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
  reconcileWatchChatMessage,
  resolvePresenceEventTimestamp,
  resolveWatchActivityByHandle,
  sanitizeQueueItemForSync,
  seedSessionsToDefaultParty,
} from './watchParty';
import type { WatchChatMessage, WatchParty, WatchQueueItem } from '../types/studio';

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
  const now = 1_700_000_100_000;
  const freshJoin = reconcilePresenceEvent({
    existing: [],
    lastEventTsByHandle: {},
    event: {
      type: 'presence',
      eventId: 'p1',
      roomCode: 'studio-lounge',
      participant: { id: 'u1', name: 'Alice', handle: 'alice', lastSeenAt: now - 20_000 },
      leaving: false,
      ts: now - 20_000,
    },
    source: 'history',
    nowMs: now,
  });
  assert.equal(freshJoin.applied, true);
  assert.equal(freshJoin.participants.length, 1);
  assert.equal(freshJoin.participants[0].handle, 'alice');
  assert.equal(freshJoin.participants[0].lastSeenAt, now - 20_000);

  const expiredJoin = reconcilePresenceEvent({
    existing: [],
    lastEventTsByHandle: {},
    event: {
      type: 'presence',
      eventId: 'p2',
      roomCode: 'studio-lounge',
      participant: { id: 'u2', name: 'Bob', handle: 'bob', lastSeenAt: now - 120_000 },
      leaving: false,
      ts: now - 120_000,
    },
    source: 'history',
    nowMs: now,
  });
  assert.equal(expiredJoin.applied, false);
  assert.equal(expiredJoin.participants.length, 0);
});

test('reconcilePresenceEvent prevents older join from resurrecting a departed viewer', () => {
  const now = 1_700_000_200_000;
  const left = reconcilePresenceEvent({
    existing: [{ id: 'u1', name: 'Alice', handle: 'alice', lastSeenAt: now - 10_000 }],
    lastEventTsByHandle: {},
    event: {
      type: 'presence',
      eventId: 'p-leave',
      roomCode: 'studio-lounge',
      participant: { id: 'u1', name: 'Alice', handle: 'alice', lastSeenAt: now - 5_000 },
      leaving: true,
      ts: now - 5_000,
    },
    source: 'history',
    nowMs: now,
  });
  assert.equal(left.applied, true);
  assert.equal(left.participants.length, 0);

  const staleJoin = reconcilePresenceEvent({
    existing: left.participants,
    lastEventTsByHandle: left.lastEventTsByHandle,
    event: {
      type: 'presence',
      eventId: 'p-old-join',
      roomCode: 'studio-lounge',
      participant: { id: 'u1', name: 'Alice', handle: 'Alice', lastSeenAt: now - 15_000 },
      leaving: false,
      ts: now - 15_000,
    },
    source: 'history',
    nowMs: now,
  });
  assert.equal(staleJoin.applied, false);
  assert.equal(staleJoin.participants.length, 0);
});

test('reconcilePresenceEvent prefers server message time and prunes stale participants', () => {
  const now = 1_700_000_300_000;
  const serverIso = new Date(now - 5_000).toISOString();
  assert.equal(resolvePresenceEventTimestamp(now - 999_999, serverIso, now), now - 5_000);

  const joined = reconcilePresenceEvent({
    existing: [{ id: 'old', name: 'Old', handle: 'old', lastSeenAt: now - 95_000 }],
    lastEventTsByHandle: {},
    event: {
      type: 'presence',
      eventId: 'p-skew',
      roomCode: 'studio-lounge',
      participant: { id: 'u3', name: 'Cara', handle: 'cara', lastSeenAt: now - 500_000 },
      leaving: false,
      ts: now - 500_000,
    },
    source: 'history',
    messageTimeIso: serverIso,
    nowMs: now,
  });
  assert.equal(joined.applied, true);
  assert.equal(joined.participants.length, 1);
  assert.equal(joined.participants[0].handle, 'cara');

  const pruned = pruneStaleParticipants(joined.participants, now + 91_000);
  assert.equal(pruned.length, 0);
});

test('reconcileWatchChatMessage upgrades optimistic messages without echoing duplicates', () => {
  const optimistic: WatchChatMessage = {
    id: 'wc-opt-1',
    authorId: 'alice',
    authorName: 'Alice Display',
    authorHandle: 'alice',
    text: 'hello room!',
    timestampTagSec: 42,
    deliveryStatus: 'sending',
    createdAt: '12:00 PM',
  };
  const serverEcho: WatchChatMessage = {
    id: 'srv-msg-101',
    authorId: 'alice',
    authorName: 'alice',
    authorHandle: 'alice',
    text: 'hello room!',
    timestampTagSec: 42,
    createdAt: '12:00 PM',
  };

  // WS echo arrives before REST response
  const afterWs = reconcileWatchChatMessage([optimistic], serverEcho);
  assert.equal(afterWs.length, 1);
  assert.equal(afterWs[0].id, 'srv-msg-101');
  assert.equal(afterWs[0].authorName, 'Alice Display');
  assert.equal(afterWs[0].deliveryStatus, 'sent');

  // REST response arrives after WS echo (no duplicate)
  const afterRest = reconcileWatchChatMessage(afterWs, serverEcho, {
    replaceOptimisticId: 'wc-opt-1',
  });
  assert.equal(afterRest.length, 1);
  assert.equal(afterRest[0].id, 'srv-msg-101');

  // Sending the exact same text again creates a second distinct message cleanly
  const secondOptimistic: WatchChatMessage = {
    id: 'wc-opt-2',
    authorId: 'alice',
    authorName: 'Alice Display',
    authorHandle: 'alice',
    text: 'hello room!',
    timestampTagSec: 42,
    deliveryStatus: 'sending',
    createdAt: '12:01 PM',
  };
  const withSecond = reconcileWatchChatMessage(afterRest, secondOptimistic);
  assert.equal(withSecond.length, 2);

  const secondServer: WatchChatMessage = {
    id: 'srv-msg-102',
    authorId: 'alice',
    authorName: 'alice',
    authorHandle: 'alice',
    text: 'hello room!',
    timestampTagSec: 42,
    createdAt: '12:01 PM',
  };
  const afterSecondEcho = reconcileWatchChatMessage(withSecond, secondServer);
  assert.equal(afterSecondEcho.length, 2);
  assert.equal(afterSecondEcho[0].id, 'srv-msg-101');
  assert.equal(afterSecondEcho[1].id, 'srv-msg-102');
});

test('resolveWatchActivityByHandle accurately resolves "eee stream" over older "Studio Lounge"', () => {
  const parties: WatchParty[] = [
    {
      code: 'studio-lounge',
      title: 'Studio Lounge',
      category: 'Visuals & Audio',
      hostId: 'm1',
      hostName: 'Studio Host',
      hostHandle: 'kaelen',
      createdAt: 1000,
      queue: [
        {
          id: 'q1',
          title: 'Ambient Chill',
          sourceType: 'ambient',
          visualMode: 'lattice',
          durationSec: 120,
          addedByHandle: 'kaelen',
          addedByName: 'Studio Host',
          addedAt: 1000,
        },
      ],
      playback: {
        currentItemId: 'q1',
        isPlaying: true,
        elapsedSec: 10,
        updatedAt: 1000,
        updatedByHandle: 'kaelen',
      },
    },
    {
      code: 'eee',
      title: 'eee stream',
      category: 'Gaming',
      hostId: 'm2',
      hostName: 'EEE Creator',
      hostHandle: 'eee-host',
      createdAt: 2000,
      queue: [
        {
          id: 'q2',
          title: 'EEE Epic Gameplay',
          sourceType: 'youtube',
          youtubeId: 'xyz123',
          durationSec: 300,
          addedByHandle: 'eee-host',
          addedByName: 'EEE Creator',
          addedAt: 2000,
        },
      ],
      playback: {
        currentItemId: 'q2',
        isPlaying: true,
        elapsedSec: 45,
        updatedAt: 2000,
        updatedByHandle: 'eee-host',
      },
    },
  ];

  // User "alex" was initially in studio-lounge at t=1000, but joined eee stream at t=5000
  const participantsByRoom = {
    'studio-lounge': [
      { id: 'u1', name: 'Alex', handle: 'alex', lastSeenAt: 1000 },
    ],
    eee: [
      { id: 'u1', name: 'Alex', handle: 'alex', lastSeenAt: 5000 },
    ],
  };

  const resolved = resolveWatchActivityByHandle({
    parties,
    participantsByRoom,
  });

  const alexActivity = resolved.get('alex');
  assert.ok(alexActivity, 'Alex should have watch activity');
  assert.equal(alexActivity.partyCode, 'eee');
  assert.equal(alexActivity.partyTitle, 'eee stream');
  assert.equal(alexActivity.mediaTitle, 'EEE Epic Gameplay');
  assert.equal(alexActivity.sourceType, 'youtube');
  assert.equal(alexActivity.isPlaying, true);

  // If a room is not yet in parties list, it falls back to Party #code rather than Studio Lounge
  const resolvedWithUnknownRoom = resolveWatchActivityByHandle({
    parties: [parties[0]], // only studio lounge
    participantsByRoom: {
      'studio-lounge': [{ id: 'u2', name: 'Bob', handle: 'bob', lastSeenAt: 1000 }],
      unknownroom: [{ id: 'u2', name: 'Bob', handle: 'bob', lastSeenAt: 9000 }],
    },
  });
  const bobActivity = resolvedWithUnknownRoom.get('bob');
  assert.ok(bobActivity);
  assert.equal(bobActivity.partyCode, 'unknownroom');
  assert.equal(bobActivity.partyTitle, 'Party #unknownroom');
});


