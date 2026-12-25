import { addHours } from 'date-fns';
import { and, eq, gt, gte, inArray, lt, or, type SQL, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { EVENT_STATUS, NIGHT_ENDS_HOUR } from '@kataar/shared';
import { stillSelling } from '@/common/db/event-times.js';
import { mayBeOnExplore } from '@/common/db/explore-state.js';
import { events, venues } from '@/common/db/schema/index.js';
import { citySpellings } from '@/modules/discover/domain/suggestions.js';

/** What Explore shows at all. A pass stands on the page of its series. */
export const isOnExplore = (now: Date): SQL | undefined =>
  and(
    eq(events.status, EVENT_STATUS.ON_SALE),
    eq(events.isPass, false),
    stillSelling(now),
    mayBeOnExplore,
  );

/** The same for all dates of a series: whatever is counted or listed, they are one. */
export const seriesKey = sql<string>`coalesce(${events.seriesId}, ${events.id})`;
export const countOfSeries = sql<number>`count(distinct ${seriesKey})::int`;

/** When the first date of its series went on sale, also one that is over by now. */
export const firstOnSaleAt =
  sql<Date | null>`coalesce((select min(first.published_at) from ${events} first where first.series_id = ${events.seriesId} and not first.is_pass), ${events.publishedAt})`.mapWith(
    events.publishedAt,
  );

/** 1 for the date that stands for its series among those that were asked for: the first that is not known to be sold out. */
export const nthOfSeries = (soldOut: string[] = []) =>
  sql<number>`row_number() over (partition by ${seriesKey} order by ${events.id} = any(${sql.param(soldOut)}::uuid[]), ${events.startsAt}, ${events.id})`;

/** What is on in a period. Last night's party is still on when the day begins, and yet no part of it. */
export const isOnBetween = (from: Date | undefined, to: Date | undefined): SQL | undefined =>
  and(
    from && or(gte(events.startsAt, from), gt(events.endsAt, addHours(from, NIGHT_ENDS_HOUR))),
    to && lt(events.startsAt, to),
  );

export const cityKey = sql<string>`lower(${venues.city})`;
/** However its organizer wrote the city, and however it is asked for. */
export const isInCity = (city: string): SQL => inArray(cityKey, citySpellings(city));

/** By how words begin: "art" is no part of a party. A term has only letters, digits and spaces, so nothing in it means anything to the pattern, and "Don't" is dont. */
export const hasWord = (column: AnyPgColumn | SQL, text: string): SQL =>
  sql`translate(${column}, '''’', '') ~* ${`\\m${text}`}`;
