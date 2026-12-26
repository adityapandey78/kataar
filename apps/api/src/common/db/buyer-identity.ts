import { sql } from 'drizzle-orm';
import { bookings, holds } from '@/common/db/schema/index.js';

/** Whom we can write to about an order: an account, or an address that was typed at the box office. Null for whoever left none. */
export const buyerIdentity = sql`coalesce(${holds.buyerId}::text, lower(${bookings.buyerEmail}))`;
