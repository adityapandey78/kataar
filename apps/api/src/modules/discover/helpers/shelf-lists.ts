import { subMilliseconds } from 'date-fns';
import { and, arrayContains, eq, gt, gte, isNotNull, lt, lte, type SQL, sql } from 'drizzle-orm';
import {
  AFFORDABLE_MINOR,
  EVENT_CATEGORY,
  indiaDay,
  type Language,
  maxOrganizerPriceFor,
  SETTING,
  SHELF_NAME,
  type ShelfName,
  startOfIndiaDay,
  weekendOf,
} from '@kataar/shared';
import { toTimestamptz } from '@/common/db/event-times.js';
import { cheapestNow } from '@/common/db/on-sale-now.js';
import { events } from '@/common/db/schema/index.js';
import { AFFORDABLE_CURRENCY, NEW_MS } from '@/modules/discover/constants/shelves.js';
import { currencyOf } from '@/modules/discover/helpers/cards.js';
import { firstOnSaleAt } from '@/modules/discover/helpers/on-explore.js';
import { isForChildren, isInCategory, isInSetting } from '@/modules/discover/helpers/visits.js';
import type { ShelfList } from '@/modules/discover/types/repositories.js';

/** What fits each shelf. `/explore/how` tells everybody, so a rule that changes here changes there on the same day. */
export const listShelves = (now: Date, language: Language | null): ShelfList[] => {
  const isToCome = gt(events.startsAt, now);
  const coming = (...fits: (SQL | undefined)[]) => and(isToCome, ...fits)!;
  const weekend = weekendOf(indiaDay(now));
  const nextWeekend = weekendOf(indiaDay(startOfIndiaDay(weekend.at(-1)!, 1)));
  const lists: Record<ShelfName, SQL[]> = {
    [SHELF_NAME.WEEKEND]: weekend.map((day) => coming(startsOn(day))),
    // Also what runs already: an exhibition is worth an evening until its last
    [SHELF_NAME.PICKED]: [isNotNull(events.pickedAt)],
    [SHELF_NAME.AFFORDABLE]: [
      coming(
        lte(cheapestNow(now), maxOrganizerPriceFor(AFFORDABLE_MINOR)),
        eq(currencyOf, AFFORDABLE_CURRENCY),
      ),
    ],
    [SHELF_NAME.FOR_CHILDREN]: [coming(isForChildren)],
    [SHELF_NAME.NEXT_WEEKEND]: nextWeekend.map((day) => coming(startsOn(day))),
    [SHELF_NAME.FRESH]: [
      coming(sql`${firstOnSaleAt} > ${toTimestamptz(subMilliseconds(now, NEW_MS))}`),
    ],
    [SHELF_NAME.FESTIVALS]: [coming(isInCategory(EVENT_CATEGORY.FESTIVAL))],
    [SHELF_NAME.OUTDOORS]: [coming(isInSetting(SETTING.OUTDOORS))],
    [SHELF_NAME.IN_LANGUAGE]:
      language === null ? [] : [coming(arrayContains(events.languages, [language]))],
  };
  return (Object.keys(lists) as ShelfName[]).flatMap((shelf) =>
    lists[shelf].map((fits) => ({ shelf, fits })),
  );
};

/** What is on over the weekend, but began before, is no plan for Saturday. */
const startsOn = (day: string): SQL | undefined =>
  and(gte(events.startsAt, startOfIndiaDay(day)), lt(events.startsAt, startOfIndiaDay(day, 1)));
