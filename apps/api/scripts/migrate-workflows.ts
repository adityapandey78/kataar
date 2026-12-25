// Creates or upgrades the workflow engine's tables (schema `dbos`) as the schema owner, and lets the API role use
// them. Runs after the Drizzle migrations in `pnpm db:migrate`.
import { DBOS } from '@dbos-inc/dbos-sdk';

const ownerUrl = process.env.DATABASE_OWNER_URL;
if (!ownerUrl) {
  throw new Error('DATABASE_OWNER_URL is required to migrate the workflow tables');
}

await DBOS.migrate(ownerUrl, {
  schemaName: process.env.DBOS_SCHEMA ?? 'dbos',
  applicationRole: 'kataar_app',
});
