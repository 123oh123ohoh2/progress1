import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CALL_EVENT_PREFIX,
  CALL_PARTICIPANT_TTL_MS,
  buildCallInboxRoomId,
  buildCallRoomId,
  buildDmCallId,
  computeAudioLevelRms,
  decodeCallSignal,
  demuxRemoteMediaTracks,
  describeMediaError,
  encodeCallLog,
  encodeCallSignal,
  extractCallLogFromText,
  formatCallDuration,
  getCallLogCopy,
  getCallLogPreviewText,
  isCallProtocolBody,
  isCallRoomId,
  isPolitePeer,
  pruneStaleCallParticipants,
  reconcileCallParticipants,
  resolveCallActivityByHandle,
} from './callProtocol';
import type { CallParticipant, CallSignalEvent } from '../types/studio';

test('buildDmCallId is deterministic regardless of argument order', () => {
  assert.equal(buildDmCallId('Alice', 'Bob'), 'dm-alice-bob');
  assert.equal(buildDmCallId('bob', 'ALICE'), 'dm-alice-bob');
  assert.equal(buildCallRoomId('DM-Alice-Bob'), 'call:dm-alice-bob');
  assert.equal(buildCallInboxRoomId('Alice '), 'call-inbox:alice');
  assert.equal(isCallRoomId('call-lobby'), true);
  assert.equal(isCallRoomId('call:vc-lounge'), true);
  assert.equal(isCallRoomId('call-inbox:alice'), true);
  assert.equal(isCallRoomId('dm:alice:bob'), false);
  assert.equal(isCallRoomId('global'), false);
});

test('encodeCallSignal and decodeCallSignal round-trip cleanly and reject non-protocol strings', () => {
  const signal: CallSignalEvent = {
    type: 'invite',
    eventId: 'inv-1',
    callId: 'dm-alice-bob',
    fromHandle: 'alice',
    fromName: 'Alice',
    fromId: 'u1',
    toHandle: 'bob',
    kind: 'dm',
    video: true,
    label: 'Alice',
    ts: 1700000000000,
  };
  const wire = encodeCallSignal(signal);
  assert.ok(wire.startsWith(CALL_EVENT_PREFIX));
  assert.equal(isCallProtocolBody(wire), true);
  assert.equal(isCallProtocolBody('hey want to hop on a call?'), false);
  assert.deepEqual(decodeCallSignal(wire), signal);
  assert.equal(decodeCallSignal('hello world'), null);
  assert.equal(decodeCallSignal(`${CALL_EVENT_PREFIX}{invalid`), null);
});

test('isPolitePeer breaks WebRTC glare deterministically', () => {
  assert.equal(isPolitePeer('alice', 'bob'), true);
  assert.equal(isPolitePeer('bob', 'alice'), false);
  assert.equal(isPolitePeer('Alice', 'bob'), true);
});

test('formatCallDuration formats mm:ss and h:mm:ss', () => {
  assert.equal(formatCallDuration(0), '00:00');
  assert.equal(formatCallDuration(9), '00:09');
  assert.equal(formatCallDuration(125), '02:05');
  assert.equal(formatCallDuration(3661), '1:01:01');
  assert.equal(formatCallDuration(-5), '00:00');
});

test('computeAudioLevelRms detects silence vs speech amplitude', () => {
  const silence = new Uint8Array(64).fill(128);
  assert.equal(computeAudioLevelRms(silence), 0);

  const loud = new Uint8Array(64).map((_, i) => (i % 2 === 0 ? 190 : 66));
  const rms = computeAudioLevelRms(loud);
  assert.ok(rms > 0.4, `Expected loud RMS > 0.4, got ${rms}`);
});

test('reconcileCallParticipants handles join, state updates, leave, and stale pruning', () => {
  const now = 1_700_000_000_000;
  const alice: CallParticipant = {
    id: 'u1',
    name: 'Alice',
    handle: 'alice',
    muted: false,
    deafened: false,
    videoEnabled: false,
    screenSharing: false,
    speaking: false,
    lastSeenAt: now - 2_000,
  };

  const joined = reconcileCallParticipants({
    existing: [],
    lastEventTsByHandle: {},
    participant: alice,
    eventTs: now - 2_000,
    source: 'remote',
    nowMs: now,
  });
  assert.equal(joined.applied, true);
  assert.equal(joined.participants.length, 1);
  assert.equal(joined.participants[0].muted, false);

  // Older join should not overwrite newer muted state
  const muted = reconcileCallParticipants({
    existing: joined.participants,
    lastEventTsByHandle: joined.lastEventTsByHandle,
    participant: { ...alice, muted: true },
    eventTs: now,
    source: 'remote',
    nowMs: now,
  });
  assert.equal(muted.participants[0].muted, true);

  const stale = reconcileCallParticipants({
    existing: muted.participants,
    lastEventTsByHandle: muted.lastEventTsByHandle,
    participant: { ...alice, muted: false },
    eventTs: now - 5_000,
    source: 'history',
    nowMs: now,
  });
  assert.equal(stale.applied, false);
  assert.equal(stale.participants[0].muted, true);

  // Pruning stale participants drops expired sessions
  const pruned = pruneStaleCallParticipants(muted.participants, now + CALL_PARTICIPANT_TTL_MS + 1);
  assert.equal(pruned.length, 0);

  // Leave removes user cleanly
  const left = reconcileCallParticipants({
    existing: muted.participants,
    lastEventTsByHandle: muted.lastEventTsByHandle,
    leavingHandle: 'alice',
    eventTs: now + 1_000,
    source: 'remote',
    nowMs: now + 1_000,
  });
  assert.equal(left.applied, true);
  assert.equal(left.participants.length, 0);
});

test('resolveCallActivityByHandle picks newest active call per member', () => {
  const resolved = resolveCallActivityByHandle({
    participantsByCallId: {
      'vc-lounge': [
        {
          id: 'u1',
          name: 'Alice',
          handle: 'alice',
          muted: false,
          deafened: false,
          videoEnabled: false,
          screenSharing: false,
          speaking: false,
          lastSeenAt: 1000,
        },
      ],
      'vc-build-room': [
        {
          id: 'u1',
          name: 'Alice',
          handle: 'alice',
          muted: false,
          deafened: false,
          videoEnabled: true,
          screenSharing: true,
          speaking: true,
          lastSeenAt: 5000,
        },
      ],
    },
    metaByCallId: {
      'vc-lounge': { kind: 'voice', label: 'Lounge' },
      'vc-build-room': { kind: 'voice', label: 'Build Room' },
    },
  });

  const alice = resolved.get('alice');
  assert.ok(alice);
  assert.equal(alice.callId, 'vc-build-room');
  assert.equal(alice.label, 'Build Room');
  assert.equal(alice.isVideo, true);
  assert.equal(alice.isScreenSharing, true);
});

test('describeMediaError returns accurate guidance for each failure mode', () => {
  const denied = describeMediaError({ name: 'NotAllowedError' }, 'audio');
  assert.match(denied, /permission was denied/i);

  const policy = describeMediaError({ name: 'NotAllowedError' }, 'audio-video', {
    frameBlocked: true,
  });
  assert.match(policy, /preview frame/i);

  const notFound = describeMediaError({ name: 'NotFoundError' }, 'audio');
  assert.match(notFound, /No microphone detected/i);

  const busy = describeMediaError({ name: 'NotReadableError' }, 'video');
  assert.match(busy, /busy in another app/i);

  const fallback = describeMediaError({ name: 'NotAllowedError' }, 'video', {
    isFallbackAudioOnly: true,
  });
  assert.match(fallback, /joined with audio only/i);

  const screenDenied = describeMediaError({ name: 'NotAllowedError' }, 'screen');
  assert.match(screenDenied, /Screen sharing permission was denied/i);

  const screenPolicy = describeMediaError({ name: 'NotAllowedError' }, 'screen', {
    frameBlocked: true,
  });
  assert.match(screenPolicy, /Screen sharing is disabled in this preview frame/i);
});

test('call-log codec round-trips and builds clear viewer-aware copy', () => {
  const wire = encodeCallLog({
    callId: 'dm-alice-bob',
    outcome: 'missed',
    video: false,
    callerHandle: 'alice',
    callerName: 'Alice',
    calleeHandle: 'bob',
    calleeName: 'Bob',
    ts: 1700000000000,
  });
  const parsed = extractCallLogFromText(wire);
  assert.equal(parsed.cleanText, '');
  assert.ok(parsed.callLog);
  assert.equal(parsed.callLog.outcome, 'missed');

  const calleeCopy = getCallLogCopy(parsed.callLog, 'bob');
  assert.equal(calleeCopy.headline, '@alice tried calling you');
  assert.equal(calleeCopy.detail, 'There was no answer');
  assert.equal(calleeCopy.ctaLabel, 'Call back');
  assert.equal(calleeCopy.tone, 'alert');

  const callerCopy = getCallLogCopy(parsed.callLog, 'alice');
  assert.equal(callerCopy.headline, 'You tried calling @bob');
  assert.equal(callerCopy.detail, 'No answer');
  assert.equal(callerCopy.ctaLabel, 'Call again');

  assert.equal(getCallLogPreviewText(parsed.callLog, 'bob'), 'Missed call from @alice');
  assert.equal(getCallLogPreviewText(parsed.callLog, 'alice'), 'No answer · call');

  const endedWire = encodeCallLog({
    callId: 'dm-alice-bob',
    outcome: 'ended',
    video: true,
    callerHandle: 'alice',
    callerName: 'Alice',
    calleeHandle: 'bob',
    calleeName: 'Bob',
    durationSec: 125,
    ts: 1700000000500,
  });
  const ended = extractCallLogFromText(endedWire).callLog;
  assert.ok(ended);
  assert.equal(getCallLogCopy(ended, 'bob').detail, 'Lasted 02:05');
  assert.equal(getCallLogPreviewText(ended, 'alice'), 'Video call · 02:05');
});

test('demuxRemoteMediaTracks separates screen share without camera and camera+screen together', () => {
  // Screen share only (no camera enabled): must route to screenVideo, NOT cameraVideo
  const screenOnly = demuxRemoteMediaTracks({
    tracks: [
      { trackId: 'a1', kind: 'audio', streamId: 'cam-stream', order: 1, ref: 'a1' },
      { trackId: 'v-scr', kind: 'video', streamId: 'scr-stream', order: 2, ref: 'v-scr' },
    ],
    mediaMeta: {
      screenTrackId: 'v-scr',
      screenStreamId: 'scr-stream',
    },
    participant: {
      videoEnabled: false,
      screenSharing: true,
      screenStreamId: 'scr-stream',
    },
  });
  assert.deepEqual(screenOnly.cameraAudio, ['a1']);
  assert.deepEqual(screenOnly.cameraVideo, []);
  assert.deepEqual(screenOnly.screenVideo, ['v-scr']);

  // Both camera and screen share with tab audio: demuxes each cleanly even if IDs arrive alongside offer
  const both = demuxRemoteMediaTracks({
    tracks: [
      { trackId: 'a-mic', kind: 'audio', streamId: 'cam-stream', order: 1, ref: 'a-mic' },
      { trackId: 'v-cam', kind: 'video', streamId: 'cam-stream', order: 2, ref: 'v-cam' },
      { trackId: 'a-tab', kind: 'audio', streamId: 'scr-stream', order: 3, ref: 'a-tab' },
      { trackId: 'v-scr', kind: 'video', streamId: 'scr-stream', order: 4, ref: 'v-scr' },
    ],
    mediaMeta: {
      cameraTrackId: 'v-cam',
      cameraStreamId: 'cam-stream',
      screenTrackId: 'v-scr',
      screenStreamId: 'scr-stream',
    },
    participant: {
      videoEnabled: true,
      screenSharing: true,
    },
  });
  assert.deepEqual(both.cameraAudio, ['a-mic']);
  assert.deepEqual(both.cameraVideo, ['v-cam']);
  assert.deepEqual(both.screenAudio, ['a-tab']);
  assert.deepEqual(both.screenVideo, ['v-scr']);

  // Offer signal preserves mediaMeta through encode/decode
  const offerSignal: CallSignalEvent = {
    type: 'offer',
    eventId: 'off-1',
    callId: 'vc-lounge',
    fromHandle: 'alice',
    toHandle: 'bob',
    sdp: { type: 'offer', sdp: 'v=0' },
    mediaMeta: {
      cameraTrackId: 'v-cam',
      cameraStreamId: 'cam-stream',
      screenTrackId: 'v-scr',
      screenStreamId: 'scr-stream',
    },
    ts: 1700000001000,
  };
  assert.deepEqual(decodeCallSignal(encodeCallSignal(offerSignal)), offerSignal);
});

