import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Far from India, so that a test fails when something reads the device's timezone instead of the venue's
process.env.TZ = 'America/Los_Angeles';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('src', import.meta.url)) } },
  // What a passing test puts into the console is what it asked for
  test: { include: ['{src,demo}/**/__test__/*.spec.ts'], silent: 'passed-only' },
});
