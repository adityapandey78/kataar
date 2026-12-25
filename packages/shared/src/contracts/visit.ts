import type { Level, Setting, WeatherPlan } from '../constants/visit.ts';

/** What somebody has to know who takes part in an event or drops in to it. The venue is the meeting point. */
export interface Visit {
  /** Null: nobody said. An outing has other words than a class: `levelOf` leaves out what does not fit. */
  level: Level | null;
  /** Empty: nobody said. */
  included: string[];
  notIncluded: string[];
  /** What people should bring. */
  bring: string[];
  /** Null: nobody said. */
  weather: WeatherPlan | null;
  /** In the organizer's own words, closed days too. */
  openingHours: string | null;
  /** Null: nobody said, and it is as usual for its type (`settingOf`). */
  setting: Setting | null;
  /** Made for them, not only allowed. Null: as usual for its type (`isForChildren`). */
  forChildren: boolean | null;
}
