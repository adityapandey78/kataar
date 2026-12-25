import { valuesOf } from '../helpers/values-of.ts';
import type { ValueOf } from '../types/helpers.ts';
import { EVENT_TYPE, type EventType } from './event-types.ts';
import { EVENT_CATEGORY, type EventCategory } from './event.ts';

/** What a visitor does at an event. It decides what the organizer is asked, and in which words buyers read it. */
export const VISIT_KIND = { WATCH: 'watch', TAKE_PART: 'take_part', DROP_IN: 'drop_in' } as const;
export type VisitKind = ValueOf<typeof VISIT_KIND>;

/** How hard an outing is, the easiest first. What each asks of somebody stands on the page, in a sentence. */
export const OUTING_LEVEL = {
  EVERYONE: 'everyone',
  EASY: 'easy',
  FITNESS: 'fitness',
  EXPERIENCE: 'experience',
} as const;
export type OutingLevel = ValueOf<typeof OUTING_LEVEL>;
export const OUTING_LEVELS = valuesOf(OUTING_LEVEL);
/** Who a class is for. "Needs fitness" says nothing about pottery. */
export const CLASS_LEVEL = {
  BEGINNERS: 'beginners',
  PRACTICE: 'practice',
  ADVANCED: 'advanced',
} as const;
export const CLASS_LEVELS = valuesOf(CLASS_LEVEL);
export const LEVEL = { ...OUTING_LEVEL, ...CLASS_LEVEL } as const;
export type Level = ValueOf<typeof LEVEL>;
export const LEVELS = valuesOf(LEVEL);

/** What happens in bad weather. */
export const WEATHER_PLAN = {
  GOES_AHEAD: 'goes_ahead',
  MAY_MOVE: 'may_move',
  MAY_BE_OFF: 'may_be_off',
} as const;
export type WeatherPlan = ValueOf<typeof WEATHER_PLAN>;
export const WEATHER_PLANS = valuesOf(WEATHER_PLAN);

export const SETTING = { INDOORS: 'indoors', OUTDOORS: 'outdoors', BOTH: 'both' } as const;
export type Setting = ValueOf<typeof SETTING>;
export const SETTINGS = valuesOf(SETTING);

/** What somebody asks for who looks at the weather. One that is both is found by either. */
export type AskedSetting = Exclude<Setting, typeof SETTING.BOTH>;
export const ASKED_SETTINGS: readonly AskedSetting[] = [SETTING.INDOORS, SETTING.OUTDOORS];

/** Where these are held unless their organizer says otherwise. Of all others nobody can tell. */
export const USUALLY_INDOORS: readonly EventCategory[] = [
  EVENT_CATEGORY.COMEDY,
  EVENT_CATEGORY.THEATRE,
  EVENT_CATEGORY.NIGHTLIFE,
];
export const MADE_FOR_CHILDREN: readonly EventType[] = [
  EVENT_TYPE.CHILDRENS_THEATRE,
  EVENT_TYPE.CHILDRENS_CAMPS,
];
