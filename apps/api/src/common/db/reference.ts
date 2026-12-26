import { sql } from 'drizzle-orm';
import { REFERENCE_LENGTH } from '@kataar/shared';
import { holds } from '@/common/db/schema/index.js';

export const reference = sql<string>`upper(right(${holds.id}::text, ${sql.raw(String(REFERENCE_LENGTH))}))`;
