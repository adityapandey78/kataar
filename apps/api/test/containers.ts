import { fileURLToPath } from 'node:url';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { GenericContainer, Wait } from 'testcontainers';

const initSql = fileURLToPath(
  new URL('../../../infra/postgres/initdb/01-roles.sql', import.meta.url),
);
const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

/** A migrated Postgres (same roles and migrations as production) and a Valkey, both real and both throwaway. */
export const startStores = async () => {
  const [postgres, valkey] = await Promise.all([
    new PostgreSqlContainer('postgres:19-alpine')
      // Every test file runs its own API with its own pools: together about 90 connections, and the default is 100
      .withCommand(['postgres', '-c', 'fsync=off', '-c', 'max_connections=300'])
      .withCopyFilesToContainer([
        { source: initSql, target: '/docker-entrypoint-initdb.d/01-roles.sql' },
      ])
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

  return {
    ownerDatabaseUrl,
    databaseUrl: `postgres://kataar_app:kataar_app@${address}/kataar`,
    valkeyUrl: `redis://${valkey.getHost()}:${valkey.getMappedPort(6379)}`,
    stop: async () => {
      await Promise.all([postgres.stop(), valkey.stop()]);
    },
  };
};
