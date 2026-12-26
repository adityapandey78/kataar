// Brings the database up to this version as the schema owner: our tables, then those of the workflow engine (schema `dbos`).
// It also runs from the API's image before a deploy, so it needs nothing that only development installs.
import { fileURLToPath } from 'node:url';
import { DBOS } from '@dbos-inc/dbos-sdk';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client } from 'pg';

const { DATABASE_OWNER_URL, DBOS_SCHEMA } = process.env;
if (!DATABASE_OWNER_URL) {
  throw new Error(
    'DATABASE_OWNER_URL is required to run migrations (it connects as the schema owner)',
  );
}

// A change to a table waits for whoever reads it, and everyone who comes after waits behind the change. It gives up instead,
// nothing is changed, and it can be run again: a deploy never holds up a sale.
const owner = new URL(DATABASE_OWNER_URL);
owner.searchParams.set('options', '-c lock_timeout=2s');

const client = new Client({ connectionString: owner.href });
await client.connect();
try {
  await migrate(drizzle(client), {
    migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)),
  });
} finally {
  await client.end();
}

await DBOS.migrate(owner.href, {
  schemaName: DBOS_SCHEMA ?? 'dbos',
  applicationRole: 'kataar_app',
});
