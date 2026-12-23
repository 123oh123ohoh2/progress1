import test from 'node:test';
import assert from 'node:assert';
import {
  getLocalDayKey,
  getPreviousDayKey,
  evaluateDmStreak,
  advanceDmStreak,
  computeDmStreakFromMessages,
  reconcileDmStreakFromMessages,
  type DmStreakMap,
} from './dmStreaks';

test('getLocalDayKey and getPreviousDayKey compute consecutive calendar dates accurately', () => {
  const today = getLocalDayKey(new Date(2026, 5, 15));
  assert.equal(today, '2026-06-15');
  const prev = getPreviousDayKey(today);
  assert.equal(prev, '2026-06-14');
});

test('evaluateDmStreak classifies active, pending_today, and expired streaks', () => {
  const today = '2026-06-15';
  const yesterday = '2026-06-14';
  const oldDay = '2026-06-10';

  assert.deepEqual(
    evaluateDmStreak({ days: 5, lastMessageDate: today, status: 'active' }, today),
    {
      days: 5,
      status: 'active',
      meSentToday: true,
      peerSentToday: true,
    }
  );

  assert.deepEqual(
    evaluateDmStreak(
      {
        days: 3,
        lastMessageDate: yesterday,
        status: 'pending_today',
        pendingDate: today,
        meSentOnPendingDate: true,
        peerSentOnPendingDate: false,
      },
      today
    ),
    {
      days: 3,
      status: 'pending_today',
      meSentToday: true,
      peerSentToday: false,
    }
  );

  assert.deepEqual(
    evaluateDmStreak({ days: 4, lastMessageDate: oldDay, status: 'active' }, today),
    {
      days: 0,
      status: 'expired',
      meSentToday: false,
      peerSentToday: false,
    }
  );
});

test('advanceDmStreak unlocks Day 1 only after BOTH sides send on the same day', () => {
  const today = '2026-06-15';

  // Only "me" sends -> does not unlock yet
  const step1 = advanceDmStreak({}, 'mateo', 'me', today);
  assert.equal(step1.incremented, false);
  assert.equal(step1.unlocked, false);
  assert.equal(step1.waitingFor, 'peer');
  assert.equal(evaluateDmStreak(step1.nextMap['mateo'], today).days, 0);

  // "peer" replies on the same day -> both unlock Day 1 together
  const step2 = advanceDmStreak(step1.nextMap, 'mateo', 'peer', today);
  assert.equal(step2.incremented, true);
  assert.equal(step2.unlocked, true);
  assert.equal(step2.waitingFor, null);
  assert.deepEqual(evaluateDmStreak(step2.nextMap['mateo'], today), {
    days: 1,
    status: 'active',
    meSentToday: true,
    peerSentToday: true,
  });

  // Reverse order ("peer" first, then "me" replies) also unlocks Day 1
  const rev1 = advanceDmStreak({}, 'clara', 'peer', today);
  assert.equal(rev1.incremented, false);
  assert.equal(rev1.waitingFor, 'me');
  const rev2 = advanceDmStreak(rev1.nextMap, 'clara', 'me', today);
  assert.equal(rev2.incremented, true);
  assert.equal(rev2.unlocked, true);
  assert.equal(rev2.nextMap['clara'].days, 1);
});

test('advanceDmStreak extends an existing streak once both sides message today and stays idempotent', () => {
  const today = '2026-06-15';
  const yesterday = '2026-06-14';

  const map: DmStreakMap = {
    kaelen: { days: 4, lastMessageDate: yesterday, status: 'pending_today' },
  };

  // Only me sends today -> still 4 pending peer reply
  const res1 = advanceDmStreak(map, 'kaelen', 'me', today);
  assert.equal(res1.incremented, false);
  assert.equal(res1.waitingFor, 'peer');
  assert.equal(res1.nextMap['kaelen'].days, 4);

  // Peer also messages today -> advances to 5
  const res2 = advanceDmStreak(res1.nextMap, 'kaelen', 'peer', today);
  assert.equal(res2.incremented, true);
  assert.equal(res2.nextMap['kaelen'].days, 5);
  assert.equal(res2.nextMap['kaelen'].lastMessageDate, today);

  // Calling again on same day is idempotent
  const res3 = advanceDmStreak(res2.nextMap, 'kaelen', 'me', today);
  assert.equal(res3.incremented, false);
  assert.equal(res3.nextMap['kaelen'].days, 5);
});

test('computeDmStreakFromMessages and reconcileDmStreakFromMessages produce identical mutual streaks for both sides', () => {
  const today = getLocalDayKey(new Date(2026, 5, 15, 12, 0));
  const messages = [
    { senderId: 'alice', createdAtIso: new Date(2026, 5, 14, 10, 0).toISOString() },
    { senderId: 'bob', createdAtIso: new Date(2026, 5, 14, 11, 0).toISOString() },
    { senderId: 'alice', createdAtIso: new Date(2026, 5, 15, 9, 0).toISOString() },
    { senderId: 'bob', createdAtIso: new Date(2026, 5, 15, 9, 5).toISOString() },
  ];

  const aliceView = computeDmStreakFromMessages(messages, ['alice'], today);
  const bobView = computeDmStreakFromMessages(messages, ['bob'], today);
  assert.equal(aliceView.days, 2);
  assert.equal(aliceView.status, 'active');
  assert.deepEqual(aliceView, bobView);

  const reconciled = reconcileDmStreakFromMessages(
    {},
    'bob',
    messages,
    ['alice'],
    true,
    today
  );
  assert.equal(reconciled.changed, true);
  assert.equal(reconciled.nextMap['bob'].days, 2);
});
