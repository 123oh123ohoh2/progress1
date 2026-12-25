import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { MakerProfile, StudioStory } from '../types/studio';
import {
  STORY_TTL_MS,
  buildFriendsStripOrder,
  decodeStoryMessage,
  encodeStoryDeleteEvent,
  encodeStoryEvent,
  formatFriendPresenceSubtitle,
  groupStoriesByAuthor,
  hasUnviewedStories,
  pruneExpiredStories,
  reconcileStoryMessages,
} from './stories';

const makeMaker = (
  id: string,
  handle: string,
  overrides: Partial<MakerProfile> = {}
): MakerProfile => ({
  id,
  name: handle.toUpperCase(),
  handle,
  avatarColor: '#2563EB',
  avatarInitials: handle.slice(0, 2).toUpperCase(),
  role: 'Maker',
  bio: '',
  streakDays: 3,
  online: true,
  statusText: '',
  following: false,
  followers: [],
  followingHandles: [],
  ...overrides,
});

describe('stories protocol and friends strip helpers', () => {
  it('encodes and decodes story events and delete events cleanly', () => {
    const now = 1_700_000_000_000;
    const story: StudioStory = {
      id: 'st-1',
      authorHandle: 'kaelen',
      authorName: 'Kaelen Sato',
      text: 'Shipping a synth prototype tonight',
      bgPreset: 'cobalt',
      createdAtMs: now,
      expiresAtMs: now + STORY_TTL_MS,
    };

    const encoded = encodeStoryEvent(story);
    const decoded = decodeStoryMessage(encoded);
    assert.ok(decoded && decoded.kind === 'story');
    assert.equal(decoded.story.id, 'st-1');
    assert.equal(decoded.story.authorHandle, 'kaelen');
    assert.equal(decoded.story.bgPreset, 'cobalt');

    const delEncoded = encodeStoryDeleteEvent('st-1');
    const delDecoded = decodeStoryMessage(delEncoded, 'kaelen');
    assert.deepEqual(delDecoded, {
      kind: 'delete',
      storyId: 'st-1',
      authorHandle: 'kaelen',
    });
  });

  it('prunes expired stories and applies deletions cleanly', () => {
    const now = 2_000_000_000_000;
    const liveStory: StudioStory = {
      id: 'live',
      authorHandle: 'sora',
      authorName: 'Sora',
      text: 'Fresh story',
      bgPreset: 'sunset',
      createdAtMs: now - 60_000,
      expiresAtMs: now + STORY_TTL_MS - 60_000,
    };
    const expiredStory: StudioStory = {
      id: 'old',
      authorHandle: 'sora',
      authorName: 'Sora',
      text: 'Expired',
      bgPreset: 'sunset',
      createdAtMs: now - STORY_TTL_MS - 5000,
      expiresAtMs: now - 5000,
    };

    const pruned = pruneExpiredStories([expiredStory, liveStory], now);
    assert.equal(pruned.length, 1);
    assert.equal(pruned[0].id, 'live');

    const reconciled = reconcileStoryMessages(
      [liveStory],
      new Set(),
      [{ body: encodeStoryDeleteEvent('live'), author: 'sora' }],
      now
    );
    assert.equal(reconciled.stories.length, 0);
    assert.ok(reconciled.deletedIds.has('live'));
  });

  it('filters mutual friends and ranks unviewed stories & live activities first', () => {
    const now = 2_000_000_000_000;
    const me = makeMaker('me', 'sora', {
      followingHandles: ['kaelen', 'nadia', 'mateo', 'oneway'],
      followers: ['kaelen', 'nadia', 'mateo'],
    });
    const kaelen = makeMaker('m1', 'kaelen', {
      online: true,
      following: true,
      followers: ['sora'],
      followingHandles: ['sora'],
    });
    const nadia = makeMaker('m2', 'nadia', {
      online: false,
      following: true,
      followers: ['sora'],
      followingHandles: ['sora'],
    });
    const mateo = makeMaker('m3', 'mateo', {
      online: true,
      following: true,
      followers: ['sora'],
      followingHandles: ['sora'],
      callActivity: { callId: 'vc-lounge', kind: 'voice', label: 'Lounge' },
    });
    const oneway = makeMaker('m4', 'oneway', {
      online: true,
      following: true,
      followers: ['sora'],
      followingHandles: [],
    });

    const nadiaStory: StudioStory = {
      id: 'st-nadia',
      authorHandle: 'nadia',
      authorName: 'Nadia',
      text: 'Studio sketch',
      bgPreset: 'sage',
      createdAtMs: now - 10_000,
      expiresAtMs: now + 100_000,
    };

    const grouped = groupStoriesByAuthor([nadiaStory], now);
    assert.equal(hasUnviewedStories(grouped.get('nadia'), {}), true);
    assert.equal(hasUnviewedStories(grouped.get('nadia'), { 'st-nadia': now }), false);

    const ordered = buildFriendsStripOrder([me, kaelen, nadia, mateo, oneway], me, grouped, {});
    assert.deepEqual(
      ordered.map((m) => m.handle),
      ['nadia', 'mateo', 'kaelen']
    );

    assert.equal(
      formatFriendPresenceSubtitle(mateo).text,
      'In Lounge'
    );
    assert.equal(
      formatFriendPresenceSubtitle({
        ...mateo,
        watchActivity: {
          partyCode: 'p1',
          partyTitle: 'Movie Night',
          mediaTitle: 'Interstellar',
          isPlaying: true,
        },
      }).text,
      'Interstellar'
    );
    assert.equal(
      formatFriendPresenceSubtitle({
        ...mateo,
        watchActivity: {
          partyCode: 'p1',
          partyTitle: 'Movie Night',
          mediaTitle: 'Interstellar',
          isPlaying: true,
        },
        listeningActivity: { isPlaying: true, trackName: 'Nights', artistNames: 'Frank Ocean' },
      }).text,
      'Nights'
    );
    // When friend has a status AND Spotify, show only status + spotify activityKind (never both strings)
    const statusWithSpotify = formatFriendPresenceSubtitle({
      ...mateo,
      customMood: { text: 'chilling', updatedAt: 100 },
      listeningActivity: { isPlaying: true, trackName: 'Nights', artistNames: 'Frank Ocean' },
    });
    assert.equal(statusWithSpotify.text, 'chilling');
    assert.equal(statusWithSpotify.activityKind, 'spotify');

    // Friends with stories still keep their @username instead of "New story" / "Story"
    assert.equal(formatFriendPresenceSubtitle(nadia).text, '@nadia');
  });
});
