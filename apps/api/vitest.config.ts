import { fileURLToPath } from 'node:url';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

const WORKER_TEST = 'test/worker.test.ts';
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
          exclude: [WORKER_TEST],
          ...withContainers,
        },
      },
      {
        extends: true,
        // Alone with its stores: a worker takes the messages of every organization, also of other files' tests.
        test: { name: 'worker', include: [WORKER_TEST], ...withContainers },
      },
    ],
  },
});
