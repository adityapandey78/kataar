import { and, eq, inArray, isNotNull, isNull, not, or, type SQL, sql } from 'drizzle-orm';
import {
  ADULT_AGE,
  alsoShownIn,
  type AskedSetting,
  EVENT_CATEGORY,
  type EventCategory,
  MADE_FOR_CHILDREN,
  OUTING_LEVELS,
  type OutingLevel,
  SECOND_CATEGORY,
  SETTING,
  USUALLY_INDOORS,
} from '@kataar/shared';
import { events } from '@/common/db/schema/index.js';

// The rules of the shared `helpers/visit.ts`, as a query asks them. `test/explore-filters.e2e.test.ts` holds the two against each other.

export const isInCategory = (category: EventCategory): SQL =>
  sql`(${events.category} = ${category} or coalesce(${inArray(events.type, alsoShownIn(category))}, false))`;

export const secondCategory = sql<EventCategory | null>`case ${events.type} ${sql.join(
  Object.entries(SECOND_CATEGORY).map(([type, category]) => sql`when ${type} then ${category}`),
  sql` `,
)} end`;

/** `settingOf`: what its organizer said, or else what is usual. */
export const isInSetting = (setting: AskedSetting): SQL | undefined => {
  const said = inArray(events.setting, [setting, SETTING.BOTH]);
  const usual =
    setting === SETTING.OUTDOORS
      ? isInCategory(EVENT_CATEGORY.OUTDOORS)
      : and(
          inArray(events.category, [...USUALLY_INDOORS]),
          not(isInCategory(EVENT_CATEGORY.OUTDOORS)),
        );
  return or(said, and(isNull(events.setting), usual));
};

export const isForChildren = sql<boolean>`(coalesce(${events.minAge}, 0) < ${ADULT_AGE} and coalesce(${events.forChildren}, ${inArray(events.type, [...MADE_FOR_CHILDREN])}, false))`;

/** A word that was chosen before the type was changed is not read. */
export const hasLevel = (level: OutingLevel): SQL | undefined =>
  and(eq(events.level, level), isInCategory(EVENT_CATEGORY.OUTDOORS));

/** Whoever goes along has to know whether they can, and what happens when it rains. Without both an outing is on Explore, and not under Outdoors. */
export const hasOutingDetails = sql<boolean>`coalesce(${and(inArray(events.level, [...OUTING_LEVELS]), isNotNull(events.weather))}, false)`;
