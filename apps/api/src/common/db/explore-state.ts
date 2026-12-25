import { and, eq, isNull, type SQL, sql } from 'drizzle-orm';
import type { ExploreState } from '@kataar/shared';
import { events, organizerChecks } from '@/common/db/schema/index.js';

/** Its organizer wants it there, Kataar has said yes to them, and has not taken the event off. Whether it is on sale is another question. */
export const mayBeOnExplore: SQL = and(
  eq(events.onExplore, true),
  isNull(events.takenOffBecause),
  // Read once for all events, and not once for each
  sql`${events.orgId} in (select ${organizerChecks.orgId} from ${organizerChecks} where ${organizerChecks.state} = 'approved')`,
)!;

const ofCheck = (column: SQL) =>
  sql`(select ${column} from ${organizerChecks} where ${organizerChecks.orgId} = ${events.orgId})`;

/** The same in a word, and why, for its organizer. A pass is never there by itself, only on the pages of its dates. */
export const exploreColumns = {
  state: sql<ExploreState>`case
    when ${events.takenOffBecause} is not null then 'taken_off'
    when not ${events.onExplore} or ${events.isPass} then 'off'
    else coalesce(${ofCheck(sql`case ${organizerChecks.state} when 'approved' then 'shown' else ${organizerChecks.state} end`)}, 'waiting') end`,
  reason: sql<string | null>`case
    when ${events.takenOffBecause} is not null then ${events.takenOffBecause}
    when ${events.onExplore} and not ${events.isPass} then ${ofCheck(sql`${organizerChecks.reason}`)} end`,
};
