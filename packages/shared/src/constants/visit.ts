import type { EventCategory } from './event.ts';
import type { EventType } from './event-types.ts';

/** How hard an outing is, the easiest first. What each asks of somebody stands on the page, in a sentence. */
export const OUTING_LEVELS = ['everyone', 'easy', 'fitness', 'experience'] as const;
export type OutingLevel = (typeof OUTING_LEVELS)[number];
/** Who a class is for. "Needs fitness" says nothing about pottery. */
export const CLASS_LEVELS = ['beginners', 'practice', 'advanced'] as const;
export const LEVELS = [...OUTING_LEVELS, ...CLASS_LEVELS] as const;
export type Level = (typeof LEVELS)[number];

/** What happens in bad weather. */
export const WEATHER_PLANS = ['goes_ahead', 'may_move', 'may_be_off'] as const;
export type WeatherPlan = (typeof WEATHER_PLANS)[number];

export const SETTINGS = ['indoors', 'outdoors', 'both'] as const;
export type Setting = (typeof SETTINGS)[number];

/** What somebody asks for who looks at the weather. One that is both is found by either. */
export const ASKED_SETTINGS = ['indoors', 'outdoors'] as const satisfies Setting[];
export type AskedSetting = (typeof ASKED_SETTINGS)[number];

/** Where these are held unless their organizer says otherwise. Of all others nobody can tell. */
export const USUALLY_INDOORS: readonly EventCategory[] = ['comedy', 'theatre', 'nightlife'];
export const MADE_FOR_CHILDREN: readonly EventType[] = ['childrens-theatre', 'childrens-camps'];
