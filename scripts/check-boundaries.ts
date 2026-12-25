import { globSync, readFileSync } from 'node:fs';
import { findViolations, type Sources } from './boundaries.ts';

process.chdir(new URL('..', import.meta.url).pathname);
const files = globSync([
  'apps/{api,web,gate}/{src,test,e2e,demo}/**/*.{ts,tsx}',
  'packages/*/src/**/*.ts',
]);
if (files.length === 0) {
  throw new Error('No source files found to check');
}

const sources: Sources = Object.fromEntries(
  files.map((file) => [file, readFileSync(file, 'utf8')]),
);
const violations = findViolations(sources);
for (const violation of violations) {
  process.stderr.write(`${violation}\n`);
}
process.stdout.write(`Import boundaries: ${files.length} files, ${violations.length} violations\n`);
process.exitCode = violations.length > 0 ? 1 : 0;
