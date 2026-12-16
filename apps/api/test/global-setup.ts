import { fileURLToPath } from 'node:url';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { GenericContainer, Wait } from 'testcontainers';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
    ownerDatabaseUrl: string;
    valkeyUrl: string;
  }
}

const initSql = fileURLToPath(new URL('../../../infra/postgres/initdb/01-roles.sql', import.meta.url));
const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

/** One real Postgres (same roles and migrations as production) and one Valkey for the whole run. */
export default async function setup(project: TestProject) {
  const [postgres, valkey] = await Promise.all([
    new PostgreSqlContainer('postgres:19-alpine')
      .withCopyFilesToContainer([{ source: initSql, target: '/docker-entrypoint-initdb.d/01-roles.sql' }])
      .start(),
    new GenericContainer('valkey/valkey:9.2-alpine')
      .withExposedPorts(6379)
      .withWaitStrategy(Wait.forLogMessage(/Ready to accept connections/))
      .start(),
  ]);

  const address = `${postgres.getHost()}:${postgres.getMappedPort(5432)}`;
  const ownerDatabaseUrl = `postgres://kataar_owner:kataar_owner@${address}/kataar`;
  const pool = new Pool({ connectionString: ownerDatabaseUrl });
  await migrate(drizzle(pool), { migrationsFolder });
  await pool.end();

  project.provide('databaseUrl', `postgres://kataar_app:kataar_app@${address}/kataar`);
  project.provide('ownerDatabaseUrl', ownerDatabaseUrl);
  project.provide('valkeyUrl', `redis://${valkey.getHost()}:${valkey.getMappedPort(6379)}`);

  return async () => {
    await Promise.all([postgres.stop(), valkey.stop()]);
  };
}
