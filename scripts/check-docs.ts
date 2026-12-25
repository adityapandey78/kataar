import { existsSync, globSync, readdirSync, readFileSync } from 'node:fs';
import { apiModuleUses, type Sources } from './boundaries.ts';
import { diagramProblems, missingPaths } from './docs.ts';

const ARCHITECTURE = 'docs/architecture.md';
/** Folders PLAN.md describes that later phases will add. */
const PLANNED = new Set(['apps/worker']);

process.chdir(new URL('..', import.meta.url).pathname);
const read = (file: string) => readFileSync(file, 'utf8');
const exists = (path: string) => existsSync(path) || PLANNED.has(path);
const documents = globSync(['*.md', 'docs/**/*.md', '.claude/**/*.md']);

const problems = documents.flatMap((file) => missingPaths(file, read(file), exists));

const architecture = read(ARCHITECTURE);
const sources: Sources = Object.fromEntries(
  globSync('apps/api/src/modules/**/*.ts').map((file) => [file, read(file)]),
);
problems.push(
  ...diagramProblems(architecture, apiModuleUses(sources)).map(
    (problem) => `${ARCHITECTURE}: ${problem}`,
  ),
);
for (const module of [
  ...readdirSync('apps/api/src/modules'),
  ...readdirSync('apps/web/src/modules'),
]) {
  if (!new RegExp(`\\b${module}\\b`).test(architecture)) {
    problems.push(`${ARCHITECTURE}: does not mention the module ${module}`);
  }
}

for (const problem of problems) {
  process.stderr.write(`${problem}\n`);
}
process.stdout.write(`Documents: ${documents.length} files, ${problems.length} problems\n`);
process.exitCode = problems.length > 0 ? 1 : 0;
