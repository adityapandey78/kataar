import { readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { storeSlugProblem } from '@kataar/shared';

it('no store can take the address of one of our own pages', () => {
  const pages = readdirSync(new URL('..', import.meta.url), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !/^[[(_]/.test(entry.name))
    .map((entry) => entry.name);
  expect(pages).toContain('dashboard');
  expect(pages.filter((page) => storeSlugProblem(page) !== 'reserved')).toEqual([]);
});
