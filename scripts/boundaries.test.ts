import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findViolations } from './boundaries.ts';

const API = 'apps/api/src';
const WEB = 'apps/web/src';
const uses = (from: string, to: string) => [
  `${API}/modules/${from}/a.ts`,
  `import { a } from '@/modules/${to}/a.js';`,
];
const only = (file: string, source: string) => findViolations({ [file]: source });

test('modules may use common, config and each other in one direction', () => {
  const sources = {
    [`${API}/modules/checkout/services/a.ts`]:
      "import { b } from '@/modules/inventory/services/b.js';\nimport { c } from '@/common/db/db.js';",
    [`${API}/modules/inventory/services/b.ts`]:
      "import { d } from '@/config/env.js';\nimport { Injectable } from '@nestjs/common';",
  };
  assert.deepEqual(findViolations(sources), []);
});

test('common may not import a module, even only a type or over several lines', () => {
  assert.equal(
    only(`${API}/common/db/schema/a.ts`, "import type { A } from '@/modules/catalog/domain/a.js';")
      .length,
    1,
  );
  assert.equal(
    only(`${API}/common/a.ts`, "import {\n  a,\n  b,\n} from '@/modules/catalog/a.js';").length,
    1,
  );
  assert.equal(only(`${WEB}/common/a.ts`, "export { a } from '@/modules/event/a';").length, 1);
  assert.equal(
    only(`${WEB}/common/a.ts`, "const a = await import('@/modules/event/a');").length,
    1,
  );
});

test('modules may not import each other in a loop, however long', () => {
  const [violation, ...rest] = findViolations(
    Object.fromEntries([uses('store', 'a'), uses('a', 'b'), uses('b', 'c'), uses('c', 'a')]),
  );
  assert.equal(violation, 'modules import each other in a loop: a -> b -> c -> a');
  assert.deepEqual(rest, []);
});

test('domain code imports no framework, database or other module', () => {
  const file = `${API}/modules/inventory/domain/a.ts`;
  for (const allowed of [
    '@/modules/inventory/domain/b.js',
    'node:crypto',
    '@kataar/shared',
    'date-fns',
    '@/common/helpers/dates.js',
    '@/common/errors/domain-error.js',
    '@/common/constants/inventory.js',
    '@/modules/inventory/constants/inventory.js',
    '@/modules/inventory/types/inventory.js',
  ]) {
    assert.deepEqual(only(file, `import { a } from '${allowed}';`), [], allowed);
  }
  for (const refused of [
    '@nestjs/common',
    'drizzle-orm',
    '@/common/db/db.js',
    '@/modules/inventory/services/holds.service.js',
    '@/modules/catalog/domain/event-rules.js',
    '@/modules/catalog/constants/events.js',
  ]) {
    assert.equal(only(file, `import { a } from '${refused}';`).length, 1, refused);
  }
});

test('what business rules use from common keeps to the same', () => {
  const file = `${API}/common/helpers/a.ts`;
  assert.deepEqual(only(file, "import { a } from 'date-fns';"), []);
  assert.equal(only(file, "import { a } from 'drizzle-orm';").length, 1);
  assert.equal(only(file, "import { a } from '@/common/db/db.js';").length, 1);
});

test('storefront modules never import each other, and nothing imports the routes', () => {
  assert.equal(
    only(`${WEB}/modules/checkout/a.ts`, "import { a } from '@/modules/event/a';").length,
    1,
  );
  assert.equal(only(`${WEB}/modules/checkout/a.ts`, "import { a } from '@/app/page';").length, 1);
  assert.deepEqual(only(`${WEB}/app/page.tsx`, "import { A } from '@/modules/event/pages/a';"), []);
});

test('tests live in __test__ folders, and may import anything', () => {
  assert.equal(only(`${API}/common/a.spec.ts`, '').length, 1);
  assert.deepEqual(
    only(`${API}/modules/a/domain/__test__/a.spec.ts`, "import { it } from 'vitest';"),
    [],
  );
});

test('every file is imported from the source root, not with ./ or ../', () => {
  for (const file of [
    `${API}/modules/store/services/a.ts`,
    'apps/api/test/fakes/a.ts',
    'apps/web/e2e/a.spec.ts',
  ]) {
    assert.equal(only(file, "import { a } from '../b.js';").length, 1, file);
    assert.equal(only(file, "import { a } from './b.js';").length, 1, file);
    assert.deepEqual(only(file, "import { a } from '@/common/b.js';"), [], file);
  }
  assert.deepEqual(only('apps/web/demo/start.ts', "import { a } from '../e2e/venues.ts';"), []);
});

test('the gate uses only its own files and packages', () => {
  const file = 'apps/gate/src/app.ts';
  assert.deepEqual(
    only(
      file,
      "import Fastify from 'fastify';\nimport { a } from '@kataar/shared';\nimport { b } from './rooms.ts';",
    ),
    [],
  );
  assert.equal(only(file, "import { a } from '../../api/src/config/env.ts';").length, 1);
});

test('the shared package depends on neither the apps nor any library', () => {
  const file = 'packages/shared/src/contracts/a.ts';
  assert.deepEqual(only(file, "import type { B } from '../constants/b.ts';"), []);
  for (const refused of ['zod', '@/common/a', '../../../../apps/api/src/a.ts']) {
    assert.equal(only(file, `import { a } from '${refused}';`).length, 1, refused);
  }
});

test('the SDK depends on nothing of ours', () => {
  const file = 'packages/sdk/src/client.ts';
  assert.deepEqual(only(file, "import type { B } from './generated.ts';"), []);
  for (const refused of ['@kataar/shared', '../../shared/src/a.ts']) {
    assert.equal(only(file, `import { a } from '${refused}';`).length, 1, refused);
  }
});

test('the demo speaks the words of the API, and knows neither the apps nor any library', () => {
  const file = 'packages/demo/src/buying/orders.ts';
  for (const allowed of ['../recording.ts', '@kataar/shared', '@kataar/sdk/openapi.json']) {
    assert.deepEqual(only(file, `import { a } from '${allowed}';`), [], allowed);
  }
  for (const refused of ['@kataar/sdk', 'zod', '../../../../apps/api/src/a.ts']) {
    assert.equal(only(file, `import { a } from '${refused}';`).length, 1, refused);
  }
});

test('one table is changed by one module; others may read it, and a Map is no table', () => {
  const schema = { [`${API}/common/db/schema/a.ts`]: "export const holds = pgTable('holds', {});" };
  const inventory = {
    [`${API}/modules/inventory/services/a.ts`]:
      'await tx.update(holds).set({}); seen.delete(eventId);',
  };
  const reader = {
    [`${API}/modules/checkout/services/a.ts`]:
      'await tx.select().from(holds); seen.delete(eventId);',
  };
  const writer = {
    [`${API}/modules/checkout/services/a.ts`]: 'await tx\n  .insert(holds).values({});',
  };
  assert.deepEqual(findViolations({ ...schema, ...inventory, ...reader }), []);
  assert.deepEqual(findViolations({ ...schema, ...inventory, ...writer }), [
    'table holds is changed by several modules: checkout, inventory',
  ]);
});

test('types stand in the types folder of their module, unless they are read off a value beside them', () => {
  const file = `${WEB}/modules/event/components/a.tsx`;
  assert.deepEqual(only(file, 'interface AProps {\n  name: string;\n}\n'), [
    `${file}: type AProps belongs in the types folder of its module`,
  ]);
  assert.equal(only(file, "export type Side = 'left' | 'right';\n").length, 1);
  assert.deepEqual(only(file, 'type Row = Awaited<ReturnType<typeof rowsOf>>[number];\n'), []);
  assert.deepEqual(only(`${WEB}/modules/event/types/components.ts`, 'export interface A {}\n'), []);
  assert.deepEqual(only(`${API}/common/db/schema/a.ts`, 'export type A = string;\n'), []);
  assert.deepEqual(only(`${WEB}/modules/event/__test__/a.spec.ts`, 'type A = string;\n'), []);
});

test('no comparison and no case holds a bare word', () => {
  const file = `${API}/modules/checkout/services/a.ts`;
  assert.deepEqual(only(file, "if (status === 'paid') {}"), [`${file}: 'paid' needs a constant`]);
  assert.equal(only(file, "switch (status) {\n  case 'paid':\n}").length, 1);
  assert.deepEqual(only(file, "if (typeof value === 'string') {}"), []);
  assert.deepEqual(only(file, 'if (status === CHECKOUT_STATUS.PAID) {}'), []);
  assert.deepEqual(only(file, "if (name === '') {}"), []);
});
