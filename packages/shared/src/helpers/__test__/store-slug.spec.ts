import { describe, expect, it } from 'vitest';
import { storeSlugProblem, suggestStoreSlug } from '../store-slug.ts';

describe('store addresses', () => {
  it.each(['rang-bhavan', 'nh7', '1of1', 'a'.repeat(40)])('accepts %s', (slug) => {
    expect(storeSlugProblem(slug)).toBeNull();
  });

  it.each([
    '',
    'ab',
    'Rang',
    'rang bhavan',
    'rang/bhavan',
    '../admin',
    '-rang',
    'rang-',
    'rang.in',
    'रंग',
    'a'.repeat(41),
    'rang\n',
  ])('refuses %j', (slug) => {
    expect(storeSlugProblem(slug)).toBe('invalid');
  });

  it.each([
    'dashboard',
    'login',
    'invitations',
    'api',
    'festivals',
    'outdoors',
    'series',
    'weekend',
  ])('keeps %s for Kataar', (slug) => {
    expect(storeSlugProblem(slug)).toBe('reserved');
  });

  it('suggests an address from a name', () => {
    expect(suggestStoreSlug('  Rang Bhavan: Live! ')).toBe('rang-bhavan-live');
    expect(suggestStoreSlug('Café Déjà Vu')).toBe('cafe-deja-vu');
    expect(suggestStoreSlug('रंग')).toBe('');
    expect(storeSlugProblem(suggestStoreSlug(`${'very '.repeat(20)}long`))).toBeNull();
  });
});
