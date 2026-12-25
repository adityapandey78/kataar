import { fileURLToPath } from 'node:url';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

/** Each alone with its stores: a worker takes the messages and mails of every organization, also of other files' tests. */
const WITH_WORKER = { worker: 'test/worker.test.ts', trust: 'test/trust.e2e.test.ts' };
/** Starting a container takes seconds, and minutes on a machine that is busy with something else. */
const withContainers = { globalSetup: ['./test/global-setup.ts'], testTimeout: 60_000, hookTimeout: 600_000 };

export default defineConfig({
  // SWC (not esbuild) so Nest's decorator metadata is emitted in tests too.
  plugins: [swc.vite()],
  resolve: {
    alias: { '@/': fileURLToPath(new URL('src/', import.meta.url)), '@test/': fileURLToPath(new URL('test/', import.meta.url)) },
  },
  test: {
    projects: [
      {
        extends: true,
        // Pure domain rules: no database, no network, milliseconds to run.
        test: { name: 'unit', include: ['src/**/__test__/*.spec.ts'] },
      },
      {
        extends: true,
        // Real Postgres and Valkey containers, shared across files.
        test: {
          name: 'integration',
          include: ['test/**/*.test.ts'],
          exclude: Object.values(WITH_WORKER),
          ...withContainers,
        },
      },
      ...Object.entries(WITH_WORKER).map(([name, file]) => ({ extends: true as const, test: { name, include: [file], ...withContainers } })),
    ],
  },
});
