import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSoundConfig,
  setSoundConfig,
  toggleSoundEnabled,
  setSoundVolume,
  getSoundVolume,
  playSound,
  playSendSound,
  playReceiveSound,
  playDmSound,
  playReactionSound,
  playListenTogetherSound,
  playNotificationSound,
  playCallJoinSound,
  playCallLeaveSound,
  playCallMuteSound,
  playCallUnmuteSound,
  playCallDeafenSound,
  playCallUndeafenSound,
} from './soundEffects';

test('soundEffects: default config fallback in node environment', () => {
  const config = getSoundConfig();
  assert.equal(typeof config.enabled, 'boolean');
  assert.equal(typeof config.volume, 'number');
  assert.ok(config.volume >= 0 && config.volume <= 1);
});

test('soundEffects: setSoundConfig clamps volume correctly', () => {
  const c1 = setSoundConfig({ volume: 1.5 });
  assert.equal(c1.volume, 1.0);

  const c2 = setSoundConfig({ volume: -0.2 });
  assert.equal(c2.volume, 0.0);

  const c3 = setSoundConfig({ volume: 0.75 });
  assert.equal(c3.volume, 0.75);

  setSoundVolume(0.45);
  assert.equal(getSoundVolume(), 0.45);
});

test('soundEffects: toggleSoundEnabled flips boolean state', () => {
  setSoundConfig({ enabled: true });
  const flipped1 = toggleSoundEnabled();
  assert.equal(flipped1, false);

  const flipped2 = toggleSoundEnabled();
  assert.equal(flipped2, true);
});

test('soundEffects: playSound runs safely without throwing in headless/node environments', () => {
  assert.doesNotThrow(() => {
    playSound('send');
    playSound('receive');
    playSound('dm');
    playSound('reaction');
    playSound('listen_together');
    playSound('notification');
    playSound('call_join');
    playSound('call_leave');
    playSound('call_mute');
    playSound('call_unmute');
    playSound('call_deafen');
    playSound('call_undeafen');
    playSound('call_ring_in');
    playSound('call_ring_out');
    playSendSound();
    playReceiveSound();
    playDmSound();
    playReactionSound();
    playListenTogetherSound();
    playNotificationSound();
    playCallJoinSound();
    playCallLeaveSound();
    playCallMuteSound();
    playCallUnmuteSound();
    playCallDeafenSound();
    playCallUndeafenSound();
  });
});
