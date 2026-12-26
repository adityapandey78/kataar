import { describe, expect, it } from 'vitest';
import { pathWithQuery, toQueryString } from '@/common/helpers/query-string';

describe('the part behind the ?', () => {
  it('leaves out what is empty, and keeps the order', () => {
    expect(
      toQueryString({
        q: 'rock & roll',
        city: null,
        sort: false,
        page: 2,
        kind: '',
        to: undefined,
      }),
    ).toBe('q=rock+%26+roll&page=2');
  });

  it('is gone with its ? when nothing is asked', () => {
    expect(pathWithQuery('/orders', { status: 'sold' })).toBe('/orders?status=sold');
    expect(pathWithQuery('/orders', { status: null })).toBe('/orders');
  });
});
