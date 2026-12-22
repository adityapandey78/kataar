import { globSync, readFileSync } from 'node:fs';
import { findViolations } from './boundaries.ts';

process.chdir(new URL('..', import.meta.url).pathname);
const files = globSync('apps/{api,web}/src/**/*.{ts,tsx}');
if (files.length === 0) throw new Error('No source files found to check');

const violations = findViolations(Object.fromEntries(files.map((file) => [file, readFileSync(file, 'utf8')])));
for (const violation of violations) process.stderr.write(`${violation}\n`);
process.stdout.write(`Import boundaries: ${files.length} files, ${violations.length} violations\n`);
process.exitCode = violations.length > 0 ? 1 : 0;
