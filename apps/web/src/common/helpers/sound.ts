import { MOUSE } from '@/common/constants/keyboard';
import { BUZZES, type Sound, SOUND, SOUND_PART, SOUNDS } from '@/common/constants/sounds';
import type { SoundPart } from '@/common/types/sound';

// Made in the browser, so there is nothing to load.

/** Pressed over and over, these would nag. */
const PAUSE_MS: Partial<Record<Sound, number>> = { limit: 2_000 };
const SHORTEST_PAUSE_MS = 40;
/** Barely there, as the owner wants it. */
const VOLUME = 0.047;
/** An open sound output costs battery. */
const IDLE_MS = 20_000;
/** Not under `kataar:`, which signing out clears: this belongs to the device and not to the person. */
const KEY = 'kataar-sound';
const SOUND_SETTING = { ON: 'on', OFF: 'off' } as const;
/** Set by a page while the entry code shows or a payment window is open. */
const QUIET = '[data-quiet]';

/** The choice where nothing can be stored: it holds for this visit. */
let unstored: boolean | null = null;
let speaker: AudioContext | null = null;
let paper: AudioBuffer | null = null;
let playing: GainNode | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;
const lastAt = new Map<Sound, number>();

export const soundIsOn = (): boolean => {
  if (unstored !== null) {
    return unstored;
  }
  try {
    const chosen = localStorage.getItem(KEY);
    if (chosen !== null) {
      return chosen === SOUND_SETTING.ON;
    }
  } catch {
    // Storage is switched off, and nobody has chosen yet
  }
  // Not on a phone until it is asked for: one that is set to silent may still click, because web sound can follow the media volume
  return !matchMedia('(pointer: coarse)').matches;
};

export const setSound = (on: boolean): void => {
  try {
    localStorage.setItem(KEY, on ? SOUND_SETTING.ON : SOUND_SETTING.OFF);
    unstored = null;
  } catch {
    unstored = on;
  }
  // The browser tells the other tabs, and not this one
  window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
  if (!on) {
    return;
  }
  speaker ??= open();
  play(SOUND.SEAT);
};

/** For `useSyncExternalStore`. */
export const onSoundChange = (tell: () => void): (() => void) => {
  window.addEventListener('storage', tell);
  return () => window.removeEventListener('storage', tell);
};

export const play = (name: Sound): void => {
  // Browsers allow neither sound nor vibration before the first press
  if (
    document.hidden ||
    !navigator.userActivation?.hasBeenActive ||
    document.querySelector(QUIET)
  ) {
    return;
  }
  const now = performance.now();
  if (now - (lastAt.get(name) ?? -Infinity) < (PAUSE_MS[name] ?? SHORTEST_PAUSE_MS)) {
    return;
  }
  lastAt.set(name, now);
  const buzz = BUZZES[name];
  if (buzz && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    navigator.vibrate?.(buzz);
  }
  if (!soundIsOn()) {
    return;
  }
  if (!speaker) {
    return warmUp();
  }
  void speaker.resume();
  clearTimeout(idle);
  idle = setTimeout(() => void speaker?.suspend(), IDLE_MS);
  // One at a time: a result takes over from the press that caused it
  playing?.gain.setTargetAtTime(0, speaker.currentTime, 0.004);
  playing = perform(SOUNDS[name], speaker, VOLUME);
};

/** The first sound output of a browser takes up to a third of a second to open, and the page stands still meanwhile. So never inside a press: the very first one may be silent. */
export const warmUp = (): void => {
  if (speaker || !soundIsOn()) {
    return;
  }
  // Safari has no idle callback
  (window.requestIdleCallback ?? setTimeout)(() => (speaker ??= open()));
};

const open = (): AudioContext => {
  // Safari: play beside the person's music, and obey the switch on the side of the phone
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) {
    session.type = 'ambient';
  }
  return new AudioContext({ latencyHint: 'interactive' });
};

/** Never twice the same: a real press lands a little differently each time. */
const perform = (parts: SoundPart[], context: BaseAudioContext, volume: number): GainNode => {
  const pitch = 0.98 + Math.random() * 0.04;
  const voice = new GainNode(context, { gain: volume * (0.85 + Math.random() * 0.15) });
  voice.connect(context.destination);
  paper ??= hiss(context);
  for (const [kind, at, lasts, from, to, loud, soft = 1] of parts) {
    const start = context.currentTime + at / 1000;
    const end = start + lasts / 1000;
    const fade = new GainNode(context, { gain: 0 });
    fade.gain.setValueAtTime(0, start);
    fade.gain.linearRampToValueAtTime(loud, start + soft / 1000);
    fade.gain.exponentialRampToValueAtTime(0.0001, end);
    fade.connect(voice);
    const glide = (frequency: AudioParam) => {
      frequency.setValueAtTime(from * pitch, start);
      frequency.exponentialRampToValueAtTime(to * pitch, end);
    };
    if (kind === SOUND_PART.TONE) {
      const tone = new OscillatorNode(context);
      glide(tone.frequency);
      tone.connect(fade);
      tone.start(start);
      tone.stop(end);
    } else {
      const noise = new AudioBufferSourceNode(context, { buffer: paper });
      const band = new BiquadFilterNode(context, { type: 'bandpass', Q: 0.9 });
      glide(band.frequency);
      noise.connect(band).connect(fade);
      noise.start(start, Math.random() * 0.5, lasts / 1000);
    }
  }
  return voice;
};

const hiss = (context: BaseAudioContext): AudioBuffer => {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.random() * 2 - 1;
  }
  return buffer;
};

const press = ({ target }: Event): void => {
  if (
    target instanceof Element &&
    target.closest('.btn:not(:disabled, [aria-busy="true"]), .switch')
  ) {
    play(SOUND.PRESS);
  }
};

/** The raised buttons sound by themselves. Everything else asks for its sound where it knows what happened. Returns the way to stop. */
export const listenForPresses = (): (() => void) => {
  let byMouse = false;
  // A mouse button clicks on its way down. A finger may be about to scroll, so its press counts when it is one.
  const down = (event: PointerEvent) => {
    warmUp();
    byMouse = event.pointerType === MOUSE;
    if (byMouse && event.button === 0) {
      press(event);
    }
  };
  const click = (event: MouseEvent) => {
    if (!byMouse || event.detail === 0) {
      press(event);
    }
  };
  document.addEventListener('pointerdown', down);
  // Before the page answers: its own sound comes after this one, and a button that turns busy is still a button
  document.addEventListener('click', click, true);
  return () => {
    document.removeEventListener('pointerdown', down);
    document.removeEventListener('click', click, true);
  };
};
