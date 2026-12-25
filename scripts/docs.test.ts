import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagramProblems, missingPaths } from './docs.ts';

const exists = (path: string) => ['docs/a.md', 'apps/api/src/main.ts', 'scripts'].includes(path);

test('finds links and paths in code that point nowhere', () => {
  const text =
    '[a](a.md#part) [b](../scripts) [gone](old.md) [web](https://example.com) `apps/api/src/main.ts:12` `apps/api/src/gone.ts` `pnpm test`';
  assert.deepEqual(missingPaths('docs/readme.md', text, exists), [
    'docs/readme.md: docs/old.md does not exist',
    'docs/readme.md: apps/api/src/gone.ts does not exist',
  ]);
});

test('ignores patterns and placeholders, which name no single file', () => {
  assert.deepEqual(
    missingPaths(
      'docs/a.md',
      '`apps/*/src` `apps/api/src/modules/<area>` `apps/api/src/{a,b}.ts` `docs/decisions/phase-<n>.md`',
      exists,
    ),
    [],
  );
});

const uses = (tickets: string[]) =>
  new Map([
    ['store', new Set(['auth', ...tickets])],
    ['audit', new Set(['auth'])],
  ]);

test('finds modules the diagram connects differently from the code', () => {
  const diagram = '```mermaid\nflowchart LR\n  store --> auth & tickets\n  audit --> auth\n```';
  assert.deepEqual(diagramProblems(diagram, uses(['tickets'])), []);
  assert.deepEqual(diagramProblems(diagram, uses(['checkout'])), [
    'missing from the diagram: store --> checkout',
    'in the diagram but not in the code: store --> tickets',
  ]);
});
