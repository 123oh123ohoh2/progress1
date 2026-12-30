import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COMMENTING_TTL_MS,
  decodeCommentingEvent,
  encodeCommentingEvent,
  formatCommentingLabel,
  pruneCommentingMap,
  reconcileCommentingMap,
  type CommentingProtocolEvent,
} from './commentPresence';

test('encodeCommentingEvent and decodeCommentingEvent round-trip cleanly', () => {
  const ev: CommentingProtocolEvent = {
    eventId: 'cmt-1',
    pinId: 'pin-42',
    handle: 'samira',
    name: 'Samira',
    avatarColor: '#3B82F6',
    avatarInitials: 'SA',
    sessionId: 'tab-1',
    active: true,
    ts: 1_700_000_000_000,
  };
  const encoded = encodeCommentingEvent(ev);
  assert.deepEqual(decodeCommentingEvent(encoded), ev);
  assert.equal(decodeCommentingEvent('hello world'), null);
});

test('reconcileCommentingMap and pruneCommentingMap add, remove, and expire commenters', () => {
  const now = 1_700_000_000_000;
  let state = reconcileCommentingMap(
    {},
    {
      eventId: 'cmt-1',
      pinId: 'pin-1',
      handle: 'alex',
      name: 'Alex',
      avatarColor: '#111111',
      avatarInitials: 'AL',
      sessionId: 'tab-2',
      active: true,
      ts: now,
    },
    { selfSessionId: 'tab-1', nowMs: now }
  );
  assert.equal(state['pin-1']?.length, 1);

  // Same session should be ignored so local tab doesn't double-show itself
  const ignoredSelf = reconcileCommentingMap(
    state,
    {
      eventId: 'cmt-2',
      pinId: 'pin-1',
      handle: 'me',
      name: 'Me',
      avatarColor: '#222222',
      avatarInitials: 'ME',
      sessionId: 'tab-1',
      active: true,
      ts: now + 100,
    },
    { selfSessionId: 'tab-1', nowMs: now + 100 }
  );
  assert.equal(ignoredSelf['pin-1']?.length, 1);

  // Clearing comment input removes commenter immediately
  state = reconcileCommentingMap(
    state,
    {
      eventId: 'cmt-3',
      pinId: 'pin-1',
      handle: 'alex',
      name: 'Alex',
      avatarColor: '#111111',
      avatarInitials: 'AL',
      sessionId: 'tab-2',
      active: false,
      ts: now + 200,
    },
    { selfSessionId: 'tab-1', nowMs: now + 200 }
  );
  assert.equal(state['pin-1'], undefined);

  // Stale heartbeat expires after TTL
  state = reconcileCommentingMap(
    {},
    {
      eventId: 'cmt-4',
      pinId: 'pin-2',
      handle: 'maya',
      name: 'Maya',
      avatarColor: '#333333',
      avatarInitials: 'MA',
      sessionId: 'tab-3',
      active: true,
      ts: now,
    },
    { selfSessionId: 'tab-1', nowMs: now }
  );
  const pruned = pruneCommentingMap(state, now + COMMENTING_TTL_MS + 10);
  assert.deepEqual(pruned, {});
});

test('formatCommentingLabel handles short handles, long handles, and multiple commenters', () => {
  const base = {
    pinId: 'pin-1',
    name: 'Test',
    avatarColor: '#000',
    avatarInitials: 'TE',
    sessionId: 's1',
    updatedAt: 1000,
  };
  assert.equal(
    formatCommentingLabel([{ ...base, handle: 'kai' }]),
    '@kai is commenting..'
  );
  assert.equal(
    formatCommentingLabel([{ ...base, handle: 'superlongusername123' }]),
    '1 person commenting..'
  );
  assert.equal(
    formatCommentingLabel([
      { ...base, handle: 'kai' },
      { ...base, handle: 'maya' },
    ]),
    '2 people commenting..'
  );
  assert.equal(
    formatCommentingLabel([
      { ...base, handle: 'kai' },
      { ...base, handle: 'maya' },
      { ...base, handle: 'leo' },
      { ...base, handle: 'zoe' },
    ]),
    '4 people commenting..'
  );
});
