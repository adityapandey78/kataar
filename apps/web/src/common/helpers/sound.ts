import { MOUSE } from '@/common/constants/keyboard';
import { BUZZES, type Sound, SOUND, SOUND_PART, SOUNDS } from '@/common/constants/sounds';
import { prefersReducedMotion } from '@/common/helpers/motion';
import type { SoundPart } from '@/common/types/sound';

/** Pressed over and over, these would nag. */
const MIN_PAUSE_MS: Partial<Record<Sound, number>> = { limit: 2_000 };
const DEFAULT_PAUSE_MS = 40;
/** Barely there, as the owner wants it. */
const VOLUME = 0.047;
/** An open sound output costs battery. */
const SUSPEND_AFTER_MS = 20_000;
/** Not under `kataar:`, which signing out clears: this belongs to the device and not to the person. */
const STORAGE_KEY = 'kataar-sound';
const SOUND_SETTING = { ON: 'on', OFF: 'off' } as const;
/** Set by a page while the entry code shows or a payment window is open. */
const QUIET_PAGE = '[data-quiet]';

let unstoredChoice: boolean | null = null;
let speaker: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let playing: GainNode | null = null;
let suspendTimer: ReturnType<typeof setTimeout> | undefined;
const lastPlayedAt = new Map<Sound, number>();

export const soundIsOn = (): boolean => {
  if (unstoredChoice !== null) {
    return unstoredChoice;
  }
  try {
    const choice = localStorage.getItem(STORAGE_KEY);
    if (choice !== null) {
      return choice === SOUND_SETTING.ON;
    }
  } catch {
    // Storage is switched off, and nobody has chosen yet
  }
  // Not on a phone until it is asked for: one that is set to silent may still click, because web sound can follow the media volume
  return !matchMedia('(pointer: coarse)').matches;
};

export const setSound = (isOn: boolean): void => {
  try {
    localStorage.setItem(STORAGE_KEY, isOn ? SOUND_SETTING.ON : SOUND_SETTING.OFF);
    unstoredChoice = null;
  } catch {
    unstoredChoice = isOn;
  }
  // The browser tells the other tabs, and not this one
  window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }));
  if (!isOn) {
    return;
  }
  speaker ??= openSpeaker();
  playSound(SOUND.SEAT);
};

export const subscribeToSound = (listener: () => void): (() => void) => {
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
};

export const playSound = (name: Sound): void => {
  // Browsers allow neither sound nor vibration before the first press
  if (
    document.hidden ||
    !navigator.userActivation?.hasBeenActive ||
    document.querySelector(QUIET_PAGE)
  ) {
    return;
  }
  const now = performance.now();
  if (now - (lastPlayedAt.get(name) ?? -Infinity) < (MIN_PAUSE_MS[name] ?? DEFAULT_PAUSE_MS)) {
    return;
  }
  lastPlayedAt.set(name, now);
  const vibration = BUZZES[name];
  if (vibration && !prefersReducedMotion()) {
    navigator.vibrate?.(vibration);
  }
  if (!soundIsOn()) {
    return;
  }
  if (!speaker) {
    return prepareSound();
  }
  void speaker.resume();
  clearTimeout(suspendTimer);
  suspendTimer = setTimeout(() => void speaker?.suspend(), SUSPEND_AFTER_MS);
  // One at a time: a result takes over from the press that caused it
  playing?.gain.setTargetAtTime(0, speaker.currentTime, 0.004);
  playing = perform(SOUNDS[name], speaker, VOLUME);
};

/** The first sound output of a browser takes up to a third of a second to open, and the page stands still meanwhile. So never inside a press: the very first one may be silent. */
export const prepareSound = (): void => {
  if (speaker || !soundIsOn()) {
    return;
  }
  // Safari has no idle callback
  (window.requestIdleCallback ?? setTimeout)(() => (speaker ??= openSpeaker()));
};

const openSpeaker = (): AudioContext => {
  // Safari: play beside the person's music, and obey the switch on the side of the phone
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) {
    session.type = 'ambient';
  }
  return new AudioContext({ latencyHint: 'interactive' });
};

/** A real press lands a little differently each time. */
const perform = (parts: SoundPart[], context: BaseAudioContext, volume: number): GainNode => {
  const pitch = 0.98 + Math.random() * 0.04;
  const voice = new GainNode(context, { gain: volume * (0.85 + Math.random() * 0.15) });
  voice.connect(context.destination);
  noiseBuffer ??= createNoise(context);
  for (const part of parts) {
    performPart(part, context, pitch, voice);
  }
  return voice;
};

const performPart = (
  [kind, delayMs, durationMs, fromHz, toHz, loudness, attackMs = 1]: SoundPart,
  context: BaseAudioContext,
  pitch: number,
  voice: GainNode,
): void => {
  const start = context.currentTime + delayMs / 1000;
  const end = start + durationMs / 1000;
  const fade = new GainNode(context, { gain: 0 });
  fade.gain.setValueAtTime(0, start);
  fade.gain.linearRampToValueAtTime(loudness, start + attackMs / 1000);
  fade.gain.exponentialRampToValueAtTime(0.0001, end);
  fade.connect(voice);
  const glide = (frequency: AudioParam) => {
    frequency.setValueAtTime(fromHz * pitch, start);
    frequency.exponentialRampToValueAtTime(toHz * pitch, end);
  };
  if (kind === SOUND_PART.TONE) {
    const tone = new OscillatorNode(context);
    glide(tone.frequency);
    tone.connect(fade);
    tone.start(start);
    tone.stop(end);
    return;
  }
  const noise = new AudioBufferSourceNode(context, { buffer: noiseBuffer });
  const band = new BiquadFilterNode(context, { type: 'bandpass', Q: 0.9 });
  glide(band.frequency);
  noise.connect(band).connect(fade);
  noise.start(start, Math.random() * 0.5, durationMs / 1000);
};

const createNoise = (context: BaseAudioContext): AudioBuffer => {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.random() * 2 - 1;
  }
  return buffer;
};

const playPress = ({ target }: Event): void => {
  if (
    target instanceof Element &&
    target.closest('.btn:not(:disabled, [aria-busy="true"]), .switch')
  ) {
    playSound(SOUND.PRESS);
  }
};

/** Returns the way to stop. */
export const listenForPresses = (): (() => void) => {
  let isMouse = false;
  // A mouse button clicks on its way down. A finger may be about to scroll, so its press counts when it is one.
  const handlePointerDown = (event: PointerEvent) => {
    prepareSound();
    isMouse = event.pointerType === MOUSE;
    if (isMouse && event.button === 0) {
      playPress(event);
    }
  };
  const handleClick = (event: MouseEvent) => {
    const isFromKeyboard = event.detail === 0;
    if (!isMouse || isFromKeyboard) {
      playPress(event);
    }
  };
  document.addEventListener('pointerdown', handlePointerDown);
  // Before the page answers: its own sound comes after this one, and a button that turns busy is still a button
  document.addEventListener('click', handleClick, true);
  return () => {
    document.removeEventListener('pointerdown', handlePointerDown);
    document.removeEventListener('click', handleClick, true);
  };
};
