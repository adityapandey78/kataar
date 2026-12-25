import { and, eq, gt, gte, lt, or, type SQL, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { NIGHT_ENDS_HOUR } from '@kataar/shared';
import { stillSelling } from '@/common/db/event-times.js';
import { mayBeOnExplore } from '@/common/db/explore-state.js';
import { events, venues } from '@/common/db/schema/index.js';

/** What Explore shows at all. */
export const listed = (now: Date): SQL | undefined => and(eq(events.status, 'on_sale'), stillSelling(now), mayBeOnExplore);

const NIGHT_MS = NIGHT_ENDS_HOUR * 60 * 60 * 1000;

/** What is on in a period. Last night's party is still on when the day begins, and yet no part of it. */
export const isOn = (from: Date | undefined, to: Date | undefined): SQL | undefined =>
  and(from && or(gte(events.startsAt, from), gt(events.endsAt, new Date(from.getTime() + NIGHT_MS))), to && lt(events.startsAt, to));

export const cityKey = sql<string>`lower(${venues.city})`;

/** By how words begin: "art" is no part of a party. A term has only letters, digits and spaces, so nothing in it means anything to the pattern, and "Don't" is dont. */
export const hasWord = (column: AnyPgColumn, text: string): SQL => sql`translate(${column}, '''’', '') ~* ${`\\m${text}`}`;
