import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { salePostings } from '@/modules/ledger/domain/postings.js';
import { postEntry } from '@/modules/ledger/services/ledger.js';
import type { JournalEntry } from '@/modules/ledger/types/services.js';
import {
  createOrganizer,
  createTestApp,
  type Organizer,
  ownerQuery,
  pgCode,
  type TestApp,
} from '@test/support.js';

const sale = (referenceId = randomUUID()): Omit<JournalEntry, 'orgId'> => ({
  kind: 'sale',
  referenceId,
  currency: 'INR',
  postings: salePostings(250_000, 200),
});

describe('ledger', () => {
  let testApp: TestApp;
  let tenantDb: TenantDb;
  let organizer: Organizer;

  beforeAll(async () => {
    testApp = await createTestApp();
    tenantDb = testApp.app.get(TenantDb);
    organizer = await createOrganizer(testApp, 'ledger');
  });

  afterAll(() => testApp.app.close());

  const linesOf = (orgId: string, referenceId: string) =>
    tenantDb.withTenant(orgId, async (tx) => {
      const result = await tx.execute<{ account: string; amount_minor: string }>(sql`
        select line.account, line.amount_minor from ledger_lines line
        join journal_entries entry on entry.id = line.entry_id
        where entry.reference_id = ${referenceId} order by line.amount_minor desc`);
      return result.rows.map((row) => ({
        account: row.account,
        amountMinor: Number(row.amount_minor),
      }));
    });

  it('records a sale as balanced lines', async () => {
    const entry = sale();
    const posted = await tenantDb.withTenant(organizer.orgId, (tx) =>
      postEntry(tx, { orgId: organizer.orgId, ...entry }),
    );

    expect(posted).toBe(true);
    expect(await linesOf(organizer.orgId, entry.referenceId)).toEqual([
      { account: 'gateway_clearing', amountMinor: 250_000 },
      { account: 'gst_payable', amountMinor: -900 },
      { account: 'platform_fee_revenue', amountMinor: -5000 },
      { account: 'organizer_payable', amountMinor: -244_100 },
    ]);
  });

  it('posts each checkout or refund once, however many times it is retried', async () => {
    const entry = sale();
    const post = () =>
      tenantDb.withTenant(organizer.orgId, (tx) =>
        postEntry(tx, { orgId: organizer.orgId, ...entry }),
      );

    const attempts = await Promise.all([post(), post(), post()]);

    expect(attempts.filter(Boolean)).toHaveLength(1);
    expect(await linesOf(organizer.orgId, entry.referenceId)).toHaveLength(4);
  });

  it('refuses at commit an entry that does not balance, even when the app-side check is skipped', async () => {
    const entryId = randomUUID();
    const unbalanced = tenantDb.withTenant(organizer.orgId, async (tx) => {
      await tx.execute(sql`insert into journal_entries (id, org_id, kind, reference_id, currency)
        values (${entryId}, ${organizer.orgId}, 'sale', ${randomUUID()}, 'INR')`);
      await tx.execute(sql`insert into ledger_lines (org_id, entry_id, account, amount_minor) values
        (${organizer.orgId}, ${entryId}, 'gateway_clearing', 100),
        (${organizer.orgId}, ${entryId}, 'organizer_payable', -99)`);
    });

    await expect(unbalanced.catch(pgCode)).resolves.toBe('23514');
  });

  it('refuses at commit an entry with no lines', async () => {
    const empty = tenantDb.withTenant(organizer.orgId, (tx) =>
      tx.execute(sql`insert into journal_entries (org_id, kind, reference_id, currency)
        values (${organizer.orgId}, 'sale', ${randomUUID()}, 'INR')`),
    );

    await expect(empty.catch(pgCode)).resolves.toBe('23514');
  });

  it.each([
    ['change', sql`update ledger_lines set amount_minor = amount_minor * 2`],
    ['delete', sql`delete from ledger_lines`],
    ['delete entries', sql`delete from journal_entries`],
  ])(
    'does not let the API %s ledger rows: corrections are reversing entries',
    async (_action, statement) => {
      const attempt = tenantDb.withTenant(organizer.orgId, (tx) => tx.execute(statement));

      await expect(attempt.catch(pgCode)).resolves.toBe('42501');
    },
  );

  it("keeps each organization's ledger private", async () => {
    const entry = sale();
    await tenantDb.withTenant(organizer.orgId, (tx) =>
      postEntry(tx, { orgId: organizer.orgId, ...entry }),
    );
    const other = await createOrganizer(testApp, 'ledger-other');

    expect(await linesOf(other.orgId, entry.referenceId)).toEqual([]);
  });

  it('keeps money records when someone tries to delete the organization', async () => {
    await tenantDb.withTenant(organizer.orgId, (tx) =>
      postEntry(tx, { orgId: organizer.orgId, ...sale() }),
    );

    const deletion = ownerQuery('delete from organization where id = $1', [organizer.orgId]);

    await expect(deletion.catch(pgCode)).resolves.toBe('23001');
  });
});
