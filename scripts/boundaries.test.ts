import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findViolations } from './boundaries.ts';

const API = 'apps/api/src';
const WEB = 'apps/web/src';
const uses = (from: string, to: string) => [`${API}/modules/${from}/a.ts`, `import { a } from '../${to}/a.js';`];
const only = (file: string, source: string) => findViolations({ [file]: source });

test('modules may use common, config and each other in one direction', () => {
  const sources = {
    [`${API}/modules/checkout/services/a.ts`]: "import { b } from '../../inventory/services/b.js';\nimport { c } from '../../../common/db/db.js';",
    [`${API}/modules/inventory/services/b.ts`]: "import { d } from '../../../config/env.js';\nimport { Injectable } from '@nestjs/common';",
  };
  assert.deepEqual(findViolations(sources), []);
});

test('common may not import a module, even only a type or over several lines', () => {
  assert.equal(only(`${API}/common/db/schema/a.ts`, "import type { A } from '../../../modules/catalog/domain/a.js';").length, 1);
  assert.equal(only(`${API}/common/a.ts`, "import {\n  a,\n  b,\n} from '../modules/catalog/a.js';").length, 1);
  assert.equal(only(`${WEB}/common/a.ts`, "export { a } from '@/modules/event/a';").length, 1);
  assert.equal(only(`${WEB}/common/a.ts`, "const a = await import('@/modules/event/a');").length, 1);
});

test('modules may not import each other in a loop, however long', () => {
  const [violation, ...rest] = findViolations(Object.fromEntries([uses('store', 'a'), uses('a', 'b'), uses('b', 'c'), uses('c', 'a')]));
  assert.equal(violation, 'modules import each other in a loop: a -> b -> c -> a');
  assert.deepEqual(rest, []);
});

test('domain code imports no framework, database or other module', () => {
  const file = `${API}/modules/inventory/domain/a.ts`;
  for (const allowed of ['./b.js', 'node:crypto', '../../../common/errors/domain-error.js', '../../../common/constants/inventory.js']) {
    assert.deepEqual(only(file, `import { a } from '${allowed}';`), [], allowed);
  }
  for (const refused of ['@nestjs/common', 'drizzle-orm', '../../../common/db/db.js', '../services/holds.service.js', '../../catalog/domain/event-rules.js']) {
    assert.equal(only(file, `import { a } from '${refused}';`).length, 1, refused);
  }
});

test('storefront modules never import each other, and nothing imports the routes', () => {
  assert.equal(only(`${WEB}/modules/checkout/a.ts`, "import { a } from '@/modules/event/a';").length, 1);
  assert.equal(only(`${WEB}/modules/checkout/a.ts`, "import { a } from '@/app/page';").length, 1);
  assert.deepEqual(only(`${WEB}/app/page.tsx`, "import { A } from '@/modules/event/pages/a';"), []);
});

test('tests live in __test__ folders, and may import anything', () => {
  assert.equal(only(`${API}/common/a.spec.ts`, '').length, 1);
  assert.deepEqual(only(`${API}/modules/a/domain/__test__/a.spec.ts`, "import { it } from 'vitest';"), []);
});
