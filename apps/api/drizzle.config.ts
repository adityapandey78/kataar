import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

if (existsSync('../../.env')) {
  process.loadEnvFile('../../.env');
}

const url = process.env.DATABASE_OWNER_URL;
if (!url) {
  throw new Error(
    'DATABASE_OWNER_URL is required to run migrations (it connects as the schema owner).',
  );
}

// A change to a table waits for whoever reads it, and everyone who comes after waits behind the change. It gives up instead,
// nothing is changed, and it can be run again: a deploy never holds up a sale.
// drizzle-kit does not print why it stopped: a migration that ends with code 1 after two seconds met a busy table.
const owner = new URL(url);
owner.searchParams.set('options', '-c lock_timeout=2s');

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/common/db/schema/index.ts',
  out: './drizzle',
  dbCredentials: { url: owner.href },
  strict: true,
});
