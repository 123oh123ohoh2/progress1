/**
 * Studio Sound Effects Engine
 * Web Audio API synthesizer for warm, tactile, zero-asset UI audio cues
 * (thocky mechanical keyboard reactions, cushioned send/receive marimbas,
 * velvet DM chimes, analog Listen Together swells, and hardware-switch call cues).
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

// Lazy-initialized AudioContext & cached mastering / noise nodes
let audioCtx: AudioContext | null = null;
let cachedBusCtx: AudioContext | null = null;
let cachedMasterBus: AudioNode | null = null;
let cachedNoiseCtx: AudioContext | null = null;
let cachedNoiseBuffer: AudioBuffer | null = null;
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

function getMasterBus(ctx: AudioContext): AudioNode {
  if (cachedBusCtx === ctx && cachedMasterBus) {
    return cachedMasterBus;
  }
  try {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, ctx.currentTime);
    compressor.knee.setValueAtTime(14, ctx.currentTime);
    compressor.ratio.setValueAtTime(3, ctx.currentTime);
    compressor.attack.setValueAtTime(0.003, ctx.currentTime);
    compressor.release.setValueAtTime(0.14, ctx.currentTime);

    const trim = ctx.createGain();
    trim.gain.setValueAtTime(0.95, ctx.currentTime);

    compressor.connect(trim);
    trim.connect(ctx.destination);

    cachedBusCtx = ctx;
    cachedMasterBus = compressor;
    return compressor;
  } catch {
    return ctx.destination;
  }
}

/**
 * Generates and caches a 0.25s warm velvet-tilted noise buffer
 * so keyboard housing & felt transients never sound harsh or fizzy.
 */
function getVelvetNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  if (cachedNoiseCtx === ctx && cachedNoiseBuffer) {
    return cachedNoiseBuffer;
  }
  try {
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.max(1024, Math.floor(sampleRate * 0.25));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Warm one-pole tilt filter
      last = last * 0.58 + white * 0.42;
      data[i] = Math.max(-1, Math.min(1, last * 1.45));
    }
    cachedNoiseCtx = ctx;
    cachedNoiseBuffer = buffer;
    return buffer;
  } catch {
    return null;
  }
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
    const raw = window.localStorage.getItem(STORAGE_KEY);
    let enabled = true;
    let volume = 0.6;

    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.enabled === 'boolean') enabled = parsed.enabled;
      if (typeof parsed.volume === 'number') volume = Math.max(0, Math.min(1, parsed.volume));
    }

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

      const notifRaw = window.localStorage.getItem(NOTIF_PREFS_KEY);
      const notifParsed = notifRaw ? JSON.parse(notifRaw) : {};
      notifParsed['chat-sounds'] = next.enabled;
      window.localStorage.setItem(NOTIF_PREFS_KEY, JSON.stringify(notifParsed));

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
 * Warm sculpted Web Audio tone with optional dynamic filter sweep and overtone shimmer
 */
function playWarmTone({
  type = 'sine',
  freqStart,
  freqEnd,
  duration,
  startTime = 0,
  peakGain = 0.2,
  attack,
  filterStart,
  filterEnd,
  filterQ = 0.8,
  harmonicRatio,
  harmonicGain = 0,
  detuneCents = 0,
}: {
  type?: OscillatorType;
  freqStart: number;
  freqEnd?: number;
  duration: number;
  startTime?: number;
  peakGain?: number;
  attack?: number;
  filterStart?: number;
  filterEnd?: number;
  filterQ?: number;
  harmonicRatio?: number;
  harmonicGain?: number;
  detuneCents?: number;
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

    const bus = getMasterBus(ctx);
    const t0 = ctx.currentTime + startTime;
    const t1 = t0 + duration;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    if (detuneCents) {
      osc.detune.setValueAtTime(detuneCents, t0);
    }
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(12, freqEnd), t1);
    }

    const attackTime = attack ?? Math.min(0.012, duration * 0.14);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(effectiveGain, t0 + Math.max(0.0015, attackTime));
    gain.gain.exponentialRampToValueAtTime(0.0001, t1);

    let targetNode: AudioNode = gain;
    if (filterStart) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(filterQ, t0);
      filter.frequency.setValueAtTime(filterStart, t0);
      if (filterEnd && filterEnd !== filterStart) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(80, filterEnd), t1);
      }
      filter.connect(gain);
      targetNode = filter;
    }

    osc.connect(targetNode);

    let harmOsc: OscillatorNode | null = null;
    if (harmonicRatio && harmonicGain > 0) {
      harmOsc = ctx.createOscillator();
      const harmGainNode = ctx.createGain();
      harmOsc.type = 'triangle';
      harmOsc.frequency.setValueAtTime(freqStart * harmonicRatio, t0);
      if (freqEnd && freqEnd !== freqStart) {
        harmOsc.frequency.exponentialRampToValueAtTime(Math.max(16, freqEnd * harmonicRatio), t1);
      }
      harmGainNode.gain.setValueAtTime(harmonicGain, t0);
      harmOsc.connect(harmGainNode);
      harmGainNode.connect(targetNode);
    }

    gain.connect(bus);

    osc.start(t0);
    osc.stop(t1 + 0.006);
    if (harmOsc) {
      harmOsc.start(t0);
      harmOsc.stop(t1 + 0.006);
    }
  } catch {
    // Gracefully handle browser audio restrictions
  }
}

/**
 * Filtered tactile noise burst for mechanical keycap & felt switch transients
 */
function playNoiseBurst({
  duration,
  startTime = 0,
  peakGain = 0.16,
  bandpassFreq,
  bandpassQ = 1.4,
  lowpassFreq = 1800,
}: {
  duration: number;
  startTime?: number;
  peakGain?: number;
  bandpassFreq: number;
  bandpassQ?: number;
  lowpassFreq?: number;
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

    const buffer = getVelvetNoiseBuffer(ctx);
    if (!buffer) return;

    const bus = getMasterBus(ctx);
    const t0 = ctx.currentTime + startTime;
    const t1 = t0 + duration;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(bandpassFreq, t0);
    bp.Q.setValueAtTime(bandpassQ, t0);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(lowpassFreq, t0);
    lp.Q.setValueAtTime(0.7, t0);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(effectiveGain, t0 + 0.0014);
    gain.gain.exponentialRampToValueAtTime(0.0001, t1);

    src.connect(bp);
    bp.connect(lp);
    lp.connect(gain);
    gain.connect(bus);

    const maxOffset = Math.max(0, buffer.duration - duration - 0.02);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
    src.start(t0, offset, duration + 0.005);
    src.stop(t1 + 0.006);
  } catch {
    // Gracefully handle browser audio restrictions
  }
}

/**
 * Custom-lubed PBT "thocky" mechanical keyboard switch synthesis:
 * 1) Creamy housing/keycap impact transient (filtered velvet noise)
 * 2) Marbly PE-foam cavity resonance (rapidly damped low-passed triangle)
 * 3) Deep case/deskmat bottom-out sub-thock (round sub-fundamental)
 * 4) Delicate micro-delayed upstroke return
 */
function playThockyKey(scale = 1, gainScale = 1, startOffset = 0): void {
  const pitch = scale * (0.96 + Math.random() * 0.08);
  const upPitch = pitch * 1.07;

  // 1. Crisp rounded PBT keycap & plate impact ("ta-")
  playNoiseBurst({
    duration: 0.012,
    startTime: startOffset,
    peakGain: 0.25 * gainScale,
    bandpassFreq: 1080 * pitch,
    bandpassQ: 1.9,
    lowpassFreq: 2450 * pitch,
  });

  // 2. Creamy PE-foam / POM plate woody knock ("tak")
  playWarmTone({
    type: 'triangle',
    freqStart: 470 * pitch,
    freqEnd: 162 * pitch,
    duration: 0.026,
    startTime: startOffset,
    peakGain: 0.3 * gainScale,
    attack: 0.0015,
    filterStart: 1550 * pitch,
    filterEnd: 380 * pitch,
    filterQ: 1.7,
  });

  // 3. Tight deskmat & polycarbonate case thock punch
  playWarmTone({
    type: 'sine',
    freqStart: 210 * pitch,
    freqEnd: 78,
    duration: 0.042,
    startTime: startOffset,
    peakGain: 0.32 * gainScale,
    attack: 0.0016,
    filterStart: 760,
    filterEnd: 220,
    filterQ: 0.9,
  });

  // 4. Snappy spring-return top-out ("-ka") at +28ms
  playNoiseBurst({
    duration: 0.009,
    startTime: startOffset + 0.028,
    peakGain: 0.14 * gainScale,
    bandpassFreq: 1380 * upPitch,
    bandpassQ: 1.85,
    lowpassFreq: 2550,
  });
  playWarmTone({
    type: 'triangle',
    freqStart: 520 * upPitch,
    freqEnd: 205 * upPitch,
    duration: 0.02,
    startTime: startOffset + 0.028,
    peakGain: 0.16 * gainScale,
    attack: 0.0015,
    filterStart: 1450,
    filterEnd: 460,
    filterQ: 1.2,
  });
}

/**
 * Clean, bright ascending crystalline chime inspired by an AI task-complete cue:
 * Soft glassy G5 -> luminous C6 bloom -> delicate airy E6 shimmer tail.
 */
function playAiTaskCompleteChime(): void {
  // 1. Opening gentle glass bell: G5
  playWarmTone({
    type: 'sine',
    freqStart: 783.99,
    duration: 0.28,
    startTime: 0,
    peakGain: 0.16,
    attack: 0.006,
    filterStart: 3800,
    filterEnd: 1900,
    harmonicRatio: 2,
    harmonicGain: 0.06,
  });

  // 2. Bright rising resolve: C6 with soft crystalline shimmer
  playWarmTone({
    type: 'sine',
    freqStart: 1046.5,
    duration: 0.48,
    startTime: 0.092,
    peakGain: 0.18,
    attack: 0.005,
    filterStart: 4400,
    filterEnd: 2000,
    harmonicRatio: 2,
    harmonicGain: 0.055,
    detuneCents: 2,
  });

  // 3. Whisper-soft major third air tail: E6
  playWarmTone({
    type: 'sine',
    freqStart: 1318.51,
    duration: 0.42,
    startTime: 0.138,
    peakGain: 0.05,
    attack: 0.01,
    filterStart: 4200,
    filterEnd: 2200,
  });
}

/**
 * Plays a predefined sound effect.
 * @param force If true, plays even if muted (useful for settings preview/test).
 */
export function playSound(effect: SoundEffectType, force = false): void {
  if (typeof window === 'undefined') return;

  const config = getSoundConfig();
  if (!config.enabled && !force) return;

  if (!force && (effect === 'receive' || effect === 'dm' || effect === 'notification')) {
    const now = Date.now();
    const last = lastPlayedAtByEffect[effect] ?? 0;
    if (now - last < 220) return;
    lastPlayedAtByEffect[effect] = now;
  }

  switch (effect) {
    case 'send': {
      // Tactile damped key thock + silky rising air-lift
      playNoiseBurst({
        duration: 0.011,
        startTime: 0,
        peakGain: 0.1,
        bandpassFreq: 900,
        bandpassQ: 1.4,
        lowpassFreq: 1650,
      });
      playWarmTone({
        type: 'sine',
        freqStart: 310,
        freqEnd: 590,
        duration: 0.075,
        startTime: 0.004,
        peakGain: 0.15,
        attack: 0.006,
        filterStart: 1900,
        filterEnd: 920,
        harmonicRatio: 2,
        harmonicGain: 0.14,
      });
      break;
    }

    case 'receive': {
      // Clean AI task-complete notification chime
      playAiTaskCompleteChime();
      break;
    }

    case 'dm': {
      // Clean AI task-complete notification chime
      playAiTaskCompleteChime();
      break;
    }

    case 'reaction': {
      // Rhythmic double-tap "taka taka" thocky mechanical keyboard switch
      playThockyKey(0.95, 1.0, 0);
      playThockyKey(1.06, 0.9, 0.088);
      break;
    }

    case 'listen_together': {
      // Lush analog Rhodes chord bloom: warm F#maj9 arpeggio
      playWarmTone({
        type: 'sine',
        freqStart: 369.99,
        duration: 0.34,
        startTime: 0,
        peakGain: 0.11,
        attack: 0.015,
        filterStart: 1100,
        filterEnd: 460,
      });
      const chord = [739.99, 932.33, 1108.73, 1396.91];
      chord.forEach((freq, i) => {
        playWarmTone({
          type: 'triangle',
          freqStart: freq,
          duration: 0.3,
          startTime: i * 0.036,
          peakGain: 0.11,
          attack: 0.01,
          filterStart: 920 + i * 260,
          filterEnd: 2300,
          detuneCents: i % 2 === 0 ? -4 : 4,
        });
      });
      break;
    }

    case 'notification': {
      // Clean AI task-complete notification chime
      playAiTaskCompleteChime();
      break;
    }

    case 'call_join': {
      // Studio-grade ascending marimba triad: B4 -> E5 -> G#5
      playWarmTone({
        type: 'sine',
        freqStart: 493.88,
        duration: 0.11,
        startTime: 0,
        peakGain: 0.17,
        attack: 0.005,
        filterStart: 1900,
        filterEnd: 780,
        harmonicRatio: 2,
        harmonicGain: 0.15,
      });
      playWarmTone({
        type: 'sine',
        freqStart: 659.25,
        duration: 0.14,
        startTime: 0.062,
        peakGain: 0.18,
        attack: 0.005,
        filterStart: 2200,
        filterEnd: 880,
        harmonicRatio: 2,
        harmonicGain: 0.14,
      });
      playWarmTone({
        type: 'sine',
        freqStart: 830.61,
        duration: 0.21,
        startTime: 0.124,
        peakGain: 0.16,
        attack: 0.006,
        filterStart: 2500,
        filterEnd: 920,
        harmonicRatio: 2,
        harmonicGain: 0.12,
      });
      break;
    }

    case 'call_leave': {
      // Calm descending wooden sign-off: E5 -> B4 -> F#4
      playWarmTone({
        type: 'sine',
        freqStart: 659.25,
        duration: 0.095,
        startTime: 0,
        peakGain: 0.16,
        attack: 0.005,
        filterStart: 1850,
        filterEnd: 740,
        harmonicRatio: 2,
        harmonicGain: 0.12,
      });
      playWarmTone({
        type: 'sine',
        freqStart: 493.88,
        duration: 0.15,
        startTime: 0.062,
        peakGain: 0.15,
        attack: 0.006,
        filterStart: 1500,
        filterEnd: 620,
      });
      break;
    }

    case 'call_ring_in': {
      // Warm, unhurried melodic ring pulse
      const notes = [523.25, 659.25, 783.99, 659.25];
      notes.forEach((freq, idx) => {
        playWarmTone({
          type: 'sine',
          freqStart: freq,
          duration: 0.18,
          startTime: idx * 0.11,
          peakGain: 0.16,
          attack: 0.008,
          filterStart: 2200,
          filterEnd: 1100,
          harmonicRatio: 2,
          harmonicGain: 0.1,
        });
      });
      break;
    }

    case 'call_ring_out': {
      // Gentle warm studio ringback fifth
      playWarmTone({
        type: 'sine',
        freqStart: 440,
        duration: 0.36,
        startTime: 0,
        peakGain: 0.085,
        attack: 0.02,
        filterStart: 1400,
        filterEnd: 900,
      });
      playWarmTone({
        type: 'sine',
        freqStart: 554.37,
        duration: 0.36,
        startTime: 0,
        peakGain: 0.065,
        attack: 0.02,
        filterStart: 1500,
        filterEnd: 950,
      });
      break;
    }

    case 'call_mute': {
      // Physical hardware switch thock + soft pitch drop
      playThockyKey(0.88, 0.52);
      playWarmTone({
        type: 'sine',
        freqStart: 440,
        freqEnd: 270,
        duration: 0.07,
        startTime: 0,
        peakGain: 0.12,
        attack: 0.004,
        filterStart: 1400,
        filterEnd: 650,
      });
      break;
    }

    case 'call_unmute': {
      // Physical hardware switch thock + bright upward lift
      playThockyKey(1.06, 0.52);
      playWarmTone({
        type: 'sine',
        freqStart: 310,
        freqEnd: 530,
        duration: 0.07,
        startTime: 0,
        peakGain: 0.13,
        attack: 0.004,
        filterStart: 1700,
        filterEnd: 1100,
      });
      break;
    }

    case 'call_deafen': {
      // Deeper dual-stage tactile mute toggle
      playThockyKey(0.8, 0.5);
      playWarmTone({
        type: 'sine',
        freqStart: 450,
        freqEnd: 260,
        duration: 0.08,
        startTime: 0,
        peakGain: 0.13,
        filterStart: 1300,
        filterEnd: 580,
      });
      playWarmTone({
        type: 'sine',
        freqStart: 320,
        freqEnd: 190,
        duration: 0.095,
        startTime: 0.055,
        peakGain: 0.12,
        filterStart: 1050,
        filterEnd: 460,
      });
      break;
    }

    case 'call_undeafen': {
      // Deeper dual-stage tactile unmute lift
      playThockyKey(1.02, 0.5);
      playWarmTone({
        type: 'sine',
        freqStart: 280,
        freqEnd: 490,
        duration: 0.08,
        startTime: 0,
        peakGain: 0.13,
        filterStart: 1500,
        filterEnd: 900,
      });
      playWarmTone({
        type: 'sine',
        freqStart: 430,
        freqEnd: 650,
        duration: 0.095,
        startTime: 0.055,
        peakGain: 0.12,
        filterStart: 1800,
        filterEnd: 1100,
      });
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
