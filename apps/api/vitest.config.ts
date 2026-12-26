import { fileURLToPath } from 'node:url';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

/** One after the other, with stores of their own: a worker takes the messages and mails of every organization, and our own figures count all of them. */
const ALONE = {
  worker: ['test/worker.test.ts'],
  trust: ['test/trust.e2e.test.ts', 'test/figures.e2e.test.ts', 'test/places-back.e2e.test.ts'],
  // Asks for every event there is, and would remember how many places those of the other files have left
  india: ['test/all-of-india.e2e.test.ts'],
  // Each has a clock of its own, and there is one queue: the worker of the one would delete what the other sends
  videos: ['test/videos.e2e.test.ts', 'test/greetings.e2e.test.ts', 'test/make-video.test.ts'],
};
/** Starting a container takes seconds, and minutes on a machine that is busy with something else. */
const withContainers = {
  globalSetup: ['./test/global-setup.ts'],
  testTimeout: 60_000,
  hookTimeout: 600_000,
};

export default defineConfig({
  // SWC (not esbuild) so Nest's decorator metadata is emitted in tests too.
  plugins: [swc.vite()],
  resolve: {
    alias: {
      '@/': fileURLToPath(new URL('src/', import.meta.url)),
      '@test/': fileURLToPath(new URL('test/', import.meta.url)),
    },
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
          exclude: Object.values(ALONE).flat(),
          ...withContainers,
        },
      },
      ...Object.entries(ALONE).map(([name, include]) => ({
        extends: true as const,
        test: { name, include, fileParallelism: false, ...withContainers },
      })),
    ],
  },
});
