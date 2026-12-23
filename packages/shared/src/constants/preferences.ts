export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

/** As Intl names them: 7:30 pm or 19:30. */
export const HOUR_CYCLES = ['h12', 'h23'] as const;
export type HourCycle = (typeof HOUR_CYCLES)[number];

/** How one person wants the organizer app, in every organization they belong to. */
export interface Preferences {
  theme: Theme;
  hourCycle: HourCycle;
  /** An IANA name such as `Asia/Kolkata`. Null follows the device. Event times are always the venue's. */
  timezone: string | null;
}

/** Dark, so the organizer's side looks like the store it runs; light is a choice. */
export const DEFAULT_PREFERENCES: Preferences = { theme: 'dark', hourCycle: 'h12', timezone: null };
