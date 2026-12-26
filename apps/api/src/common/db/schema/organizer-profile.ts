import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { tenantIsolation, tenantOrgId } from '@/common/db/schema/rls.js';

export const organizerProfiles = pgTable(
  'organizer_profiles',
  {
    orgId: tenantOrgId().primaryKey(),
    legalName: text('legal_name').notNull(),
    address: text('address').notNull(),
    email: text('email').notNull(),
    phone: text('phone'),
    gstin: text('gstin'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (table) => [tenantIsolation(table.orgId)],
);

/** What anybody may read of it. */
export const profileFields = {
  legalName: organizerProfiles.legalName,
  address: organizerProfiles.address,
  email: organizerProfiles.email,
  phone: organizerProfiles.phone,
  gstin: organizerProfiles.gstin,
};
