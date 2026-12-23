import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getDistanceFromBottom,
  isNearBottom,
  shouldAutoScrollToBottom,
} from './chatScroll';

test('getDistanceFromBottom clamps negative overscroll values to zero', () => {
  assert.equal(getDistanceFromBottom(800, 1000, 200), 0);
  assert.equal(getDistanceFromBottom(900, 1000, 200), 0);
  assert.equal(getDistanceFromBottom(500, 1000, 200), 300);
});

test('isNearBottom treats short non-scrollable lists and near-bottom positions as sticky', () => {
  assert.equal(isNearBottom(0, 300, 500), true);
  assert.equal(isNearBottom(700, 1000, 200, 160), true);
  assert.equal(isNearBottom(640, 1000, 200, 160), true);
  assert.equal(isNearBottom(639, 1000, 200, 160), false);
  assert.equal(isNearBottom(0, 1000, 200, 160), false);
});

test('shouldAutoScrollToBottom always scrolls on scope change, forced send, or outgoing message', () => {
  assert.equal(
    shouldAutoScrollToBottom({
      scopeChanged: true,
      forced: false,
      stickToBottom: false,
    }),
    true
  );
  assert.equal(
    shouldAutoScrollToBottom({
      scopeChanged: false,
      forced: true,
      stickToBottom: false,
    }),
    true
  );
  assert.equal(
    shouldAutoScrollToBottom({
      scopeChanged: false,
      forced: false,
      stickToBottom: false,
      lastMessageIsOutgoing: true,
    }),
    true
  );
  assert.equal(
    shouldAutoScrollToBottom({
      scopeChanged: false,
      forced: false,
      stickToBottom: true,
    }),
    true
  );
  assert.equal(
    shouldAutoScrollToBottom({
      scopeChanged: false,
      forced: false,
      stickToBottom: false,
      lastMessageIsOutgoing: false,
    }),
    false
  );
});
