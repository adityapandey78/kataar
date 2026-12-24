import { and, eq, type SQL, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { stillSelling } from '@/common/db/event-times.js';
import { events, venues } from '@/common/db/schema/index.js';

/** What Explore shows at all. */
export const listed = (now: Date): SQL | undefined => and(eq(events.status, 'on_sale'), stillSelling(now));

export const cityKey = sql<string>`lower(${venues.city})`;

/** By how words begin: "art" is no part of a party. A term has only letters, digits and spaces, so nothing in it means anything to the pattern, and "Don't" is dont. */
export const hasWord = (column: AnyPgColumn, text: string): SQL => sql`translate(${column}, '''’', '') ~* ${`\\m${text}`}`;
