-- Runs once when the Postgres volume is first created (local dev and tests only).
-- kataar_owner owns the schema and runs migrations.
-- kataar_app is what the API connects as: it cannot bypass row-level security.
CREATE ROLE kataar_owner LOGIN PASSWORD 'kataar_owner';
CREATE ROLE kataar_app LOGIN PASSWORD 'kataar_app' NOBYPASSRLS;
CREATE DATABASE kataar OWNER kataar_owner;

\connect kataar

ALTER SCHEMA public OWNER TO kataar_owner;
GRANT USAGE ON SCHEMA public TO kataar_app;
ALTER DEFAULT PRIVILEGES FOR ROLE kataar_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kataar_app;
ALTER DEFAULT PRIVILEGES FOR ROLE kataar_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO kataar_app;

-- Per-statement timings for performance work; docker-compose preloads the library.
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
