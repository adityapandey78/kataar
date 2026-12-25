import { valuesOf } from '../helpers/values-of.ts';
import type { ValueOf } from '../types/helpers.ts';

export const THEME = { SYSTEM: 'system', LIGHT: 'light', DARK: 'dark' } as const;
export type Theme = ValueOf<typeof THEME>;
export const THEMES = valuesOf(THEME);

/** As Intl names them: 7:30 pm or 19:30. */
export const HOUR_CYCLE = { TWELVE_HOURS: 'h12', TWENTY_FOUR_HOURS: 'h23' } as const;
export type HourCycle = ValueOf<typeof HOUR_CYCLE>;
export const HOUR_CYCLES = valuesOf(HOUR_CYCLE);

/** How one person wants the organizer app, in every organization they belong to. */
export interface Preferences {
  theme: Theme;
  hourCycle: HourCycle;
  /** An IANA name such as `Asia/Kolkata`. Null follows the device. Event times are always the venue's. */
  timezone: string | null;
}

/** Dark, so the organizer's side looks like the store it runs; light is a choice. */
export const DEFAULT_PREFERENCES: Preferences = {
  theme: THEME.DARK,
  hourCycle: HOUR_CYCLE.TWELVE_HOURS,
  timezone: null,
};
