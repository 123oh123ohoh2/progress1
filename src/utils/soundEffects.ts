/**
 * Studio Sound Effects Engine
 * Web Audio API synthesizer for low-latency, zero-asset UI audio cues
 * (message send/receive, direct messages, reaction pops, Spotify Listen Together sync).
 */

export type SoundEffectType =
  | 'send'
  | 'receive'
  | 'dm'
  | 'reaction'
  | 'listen_together'
  | 'notification'
  | 'call_join'
  | 'call_leave'
  | 'call_ring_in'
  | 'call_ring_out'
  | 'call_mute'
  | 'call_unmute'
  | 'call_deafen'
  | 'call_undeafen';

export interface SoundConfig {
  enabled: boolean;
  volume: number; // 0.0 to 1.0
}

const STORAGE_KEY = 'studio_sound_effects';
const NOTIF_PREFS_KEY = 'notifPrefs';

// In-memory state for SSR/headless testing
const memoryConfig: SoundConfig = {
  enabled: true,
  volume: 0.6,
};

// Lazy-initialized AudioContext
let audioCtx: AudioContext | null = null;
const lastPlayedAtByEffect: Partial<Record<SoundEffectType, number>> = {};

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtxClass =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtxClass) return null;

  if (!audioCtx) {
    try {
      audioCtx = new AudioCtxClass();
    } catch {
      audioCtx = null;
    }
  }
  return audioCtx;
}

export function unlockAudioContext(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

/**
 * Reads stored sound preferences, respecting both studio_sound_effects and notifPrefs['chat-sounds']
 */
export function getSoundConfig(): SoundConfig {
  if (typeof window === 'undefined') {
    return { ...memoryConfig };
  }

  try {
    // Check specific sound setting
    const raw = window.localStorage.getItem(STORAGE_KEY);
    let enabled = true;
    let volume = 0.6;

    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.enabled === 'boolean') enabled = parsed.enabled;
      if (typeof parsed.volume === 'number') volume = Math.max(0, Math.min(1, parsed.volume));
    }

    // Also check notifPrefs for chat-sounds toggle
    const notifRaw = window.localStorage.getItem(NOTIF_PREFS_KEY);
    if (notifRaw) {
      const notifParsed = JSON.parse(notifRaw);
      if (typeof notifParsed['chat-sounds'] === 'boolean') {
        enabled = notifParsed['chat-sounds'];
      }
    }

    return { enabled, volume };
  } catch {
    return { enabled: true, volume: 0.6 };
  }
}

/**
 * Updates sound preferences and syncs to localStorage and notifPrefs
 */
export function setSoundConfig(update: Partial<SoundConfig>): SoundConfig {
  const current = getSoundConfig();
  const next: SoundConfig = {
    enabled: update.enabled !== undefined ? update.enabled : current.enabled,
    volume:
      update.volume !== undefined
        ? Math.max(0, Math.min(1, update.volume))
        : current.volume,
  };

  memoryConfig.enabled = next.enabled;
  memoryConfig.volume = next.volume;

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));

      // Keep notifPrefs in sync
      const notifRaw = window.localStorage.getItem(NOTIF_PREFS_KEY);
      const notifParsed = notifRaw ? JSON.parse(notifRaw) : {};
      notifParsed['chat-sounds'] = next.enabled;
      window.localStorage.setItem(NOTIF_PREFS_KEY, JSON.stringify(notifParsed));

      // Dispatch storage event so other components or tabs can re-render
      window.dispatchEvent(new CustomEvent('studio-sound-config-changed', { detail: next }));
    } catch {
      // Ignore storage errors
    }
  }

  return next;
}

export function isSoundEnabled(): boolean {
  return getSoundConfig().enabled;
}

export function toggleSoundEnabled(): boolean {
  const current = getSoundConfig();
  const updated = setSoundConfig({ enabled: !current.enabled });
  return updated.enabled;
}

export function setSoundVolume(volume: number): void {
  setSoundConfig({ volume });
}

export function getSoundVolume(): number {
  return getSoundConfig().volume;
}

/**
 * Low-level synthesizer using Web Audio API
 */
function playTone({
  type = 'sine',
  freqStart,
  freqEnd,
  duration,
  startTime = 0,
  peakGain = 0.2,
  filterFreq,
}: {
  type?: OscillatorType;
  freqStart: number;
  freqEnd?: number;
  duration: number;
  startTime?: number;
  peakGain?: number;
  filterFreq?: number;
}): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const config = getSoundConfig();
    const effectiveGain = peakGain * config.volume;
    if (effectiveGain <= 0.0001) return;

    const t0 = ctx.currentTime + startTime;
    const t1 = t0 + duration;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(10, freqEnd), t1);
    }

    // Soft envelope to avoid clicks
    const attack = Math.min(0.015, duration * 0.15);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(effectiveGain, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t1);

    if (filterFreq) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterFreq, t0);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(ctx.destination);

    osc.start(t0);
    osc.stop(t1);
  } catch {
    // Gracefully handle browser audio restrictions
  }
}

/**
 * Plays a predefined sound effect.
 * @param force If true, plays even if muted (useful for settings preview/test).
 */
export function playSound(effect: SoundEffectType, force = false): void {
  if (typeof window === 'undefined') return;

  const config = getSoundConfig();
  if (!config.enabled && !force) return;

  if (!force && (effect === 'dm' || effect === 'notification')) {
    const now = Date.now();
    const last = lastPlayedAtByEffect[effect] ?? 0;
    if (now - last < 220) return;
    lastPlayedAtByEffect[effect] = now;
  }

  switch (effect) {
    case 'send': {
      // Subtle, satisfying whoosh-pop: 420Hz -> 640Hz in 80ms
      playTone({
        type: 'sine',
        freqStart: 420,
        freqEnd: 640,
        duration: 0.08,
        peakGain: 0.16,
      });
      break;
    }

    case 'receive': {
      // Pleasant double chime: D5 (587Hz) then A5 (880Hz)
      playTone({
        type: 'triangle',
        freqStart: 587.33,
        duration: 0.07,
        startTime: 0,
        peakGain: 0.18,
        filterFreq: 2200,
      });
      playTone({
        type: 'sine',
        freqStart: 880,
        duration: 0.14,
        startTime: 0.06,
        peakGain: 0.16,
        filterFreq: 2400,
      });
      break;
    }

    case 'dm': {
      // Discord-style recognizable crystal ping: G5 (784Hz) then C6 (1046Hz)
      playTone({
        type: 'sine',
        freqStart: 783.99,
        duration: 0.08,
        startTime: 0,
        peakGain: 0.2,
      });
      playTone({
        type: 'triangle',
        freqStart: 1046.5,
        duration: 0.18,
        startTime: 0.07,
        peakGain: 0.22,
        filterFreq: 2800,
      });
      break;
    }

    case 'reaction': {
      // Bubbly rubber pop: fast frequency drop 680Hz -> 260Hz in 65ms
      playTone({
        type: 'sine',
        freqStart: 680,
        freqEnd: 260,
        duration: 0.065,
        peakGain: 0.22,
      });
      break;
    }

    case 'listen_together': {
      // Lush harmonic synth sparkle: F#5 (740Hz), A#5 (932Hz), C#6 (1109Hz), F6 (1397Hz)
      const chord = [739.99, 932.33, 1108.73, 1396.91];
      chord.forEach((freq, i) => {
        playTone({
          type: 'triangle',
          freqStart: freq,
          duration: 0.28,
          startTime: i * 0.035,
          peakGain: 0.12,
          filterFreq: 2600,
        });
      });
      break;
    }

    case 'notification': {
      // Clean notification ping: E5 (659Hz)
      playTone({
        type: 'sine',
        freqStart: 659.25,
        duration: 0.15,
        peakGain: 0.18,
      });
      break;
    }

    case 'call_join': {
      // Discord-inspired warm ascending join chime: B4 -> E5 -> G#5
      playTone({ type: 'triangle', freqStart: 493.88, duration: 0.08, startTime: 0, peakGain: 0.18, filterFreq: 2000 });
      playTone({ type: 'sine', freqStart: 659.25, duration: 0.12, startTime: 0.065, peakGain: 0.2 });
      playTone({ type: 'sine', freqStart: 830.61, duration: 0.18, startTime: 0.125, peakGain: 0.16 });
      break;
    }

    case 'call_leave': {
      // Warm descending disconnect chime: E5 -> B4 -> G#4
      playTone({ type: 'triangle', freqStart: 659.25, duration: 0.075, startTime: 0, peakGain: 0.17, filterFreq: 1800 });
      playTone({ type: 'sine', freqStart: 493.88, duration: 0.14, startTime: 0.065, peakGain: 0.16 });
      break;
    }

    case 'call_ring_in': {
      // Pleasant melodic Discord-like incoming call ring pulse
      const notes = [523.25, 659.25, 783.99, 659.25];
      notes.forEach((freq, idx) => {
        playTone({
          type: 'sine',
          freqStart: freq,
          duration: 0.16,
          startTime: idx * 0.11,
          peakGain: 0.18,
          filterFreq: 2600,
        });
      });
      break;
    }

    case 'call_ring_out': {
      // Soft gentle outgoing ringback tone
      playTone({ type: 'sine', freqStart: 440, duration: 0.35, startTime: 0, peakGain: 0.09 });
      playTone({ type: 'sine', freqStart: 554.37, duration: 0.35, startTime: 0, peakGain: 0.07 });
      break;
    }

    case 'call_mute': {
      playTone({ type: 'triangle', freqStart: 520, freqEnd: 340, duration: 0.07, peakGain: 0.16, filterFreq: 1600 });
      break;
    }

    case 'call_unmute': {
      playTone({ type: 'triangle', freqStart: 360, freqEnd: 580, duration: 0.07, peakGain: 0.16, filterFreq: 1900 });
      break;
    }

    case 'call_deafen': {
      playTone({ type: 'sine', freqStart: 480, freqEnd: 290, duration: 0.08, startTime: 0, peakGain: 0.16 });
      playTone({ type: 'sine', freqStart: 350, freqEnd: 220, duration: 0.09, startTime: 0.055, peakGain: 0.14 });
      break;
    }

    case 'call_undeafen': {
      playTone({ type: 'sine', freqStart: 310, freqEnd: 520, duration: 0.08, startTime: 0, peakGain: 0.16 });
      playTone({ type: 'sine', freqStart: 460, freqEnd: 680, duration: 0.09, startTime: 0.055, peakGain: 0.14 });
      break;
    }
  }
}

// Convenience helpers
export const playSendSound = () => playSound('send');
export const playReceiveSound = () => playSound('receive');
export const playDmSound = () => playSound('dm');
export const playReactionSound = () => playSound('reaction');
export const playListenTogetherSound = () => playSound('listen_together');
export const playNotificationSound = () => playSound('notification');
export const playCallJoinSound = () => playSound('call_join');
export const playCallLeaveSound = () => playSound('call_leave');
export const playCallRingInSound = () => playSound('call_ring_in');
export const playCallRingOutSound = () => playSound('call_ring_out');
export const playCallMuteSound = () => playSound('call_mute');
export const playCallUnmuteSound = () => playSound('call_unmute');
export const playCallDeafenSound = () => playSound('call_deafen');
export const playCallUndeafenSound = () => playSound('call_undeafen');
