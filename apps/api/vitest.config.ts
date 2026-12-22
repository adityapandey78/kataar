import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // SWC (not esbuild) so Nest's decorator metadata is emitted in tests too.
  plugins: [swc.vite()],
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
          globalSetup: ['./test/global-setup.ts'],
          testTimeout: 30_000,
          hookTimeout: 120_000,
        },
      },
    ],
  },
});
