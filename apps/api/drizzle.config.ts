import { defineConfig } from 'drizzle-kit';

// Only makes migrations. They are run by `scripts/migrate.ts`.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/common/db/schema/index.ts',
  out: './drizzle',
});
