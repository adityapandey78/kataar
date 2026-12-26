import type { Level, Setting, WeatherPlan } from '../constants/visit.ts';

export interface Visit {
  /** Null: nobody said. An outing has other words than a class: `levelOf` leaves out what does not fit. */
  level: Level | null;
  included: string[];
  notIncluded: string[];
  bring: string[];
  weather: WeatherPlan | null;
  openingHours: string | null;
  /** Null: nobody said, and it is as usual for its type (`settingOf`). */
  setting: Setting | null;
  /** Made for them, not only allowed. Null: as usual for its type (`isForChildren`). */
  forChildren: boolean | null;
}
