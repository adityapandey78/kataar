import { Client } from 'pg';
import { afterEach, beforeEach, describe, expect, inject, it } from 'vitest';
import { bringUpToDate } from '@test/containers.js';

describe('bringing the database up to date', () => {
  let someone: Client;
  beforeEach(async () => {
    someone = new Client({ connectionString: inject('ownerDatabaseUrl') });
    await someone.connect();
  });
  afterEach(() => someone.end());

  it.each([
    ['ours', 'drizzle.__drizzle_migrations'],
    ['the workflow engine', 'dbos.dbos_migrations'],
  ])(
    'gives up when a table of %s is busy, instead of holding up everybody behind it, and can be run again',
    async (_whose, table) => {
      await someone.query(`begin; lock table ${table} in access exclusive mode`);
      await expect(bringUpToDate(inject('ownerDatabaseUrl'))).rejects.toThrow(/lock timeout/);

      await someone.query('rollback');
      await expect(bringUpToDate(inject('ownerDatabaseUrl'))).resolves.toBeDefined();
    },
  );
});
