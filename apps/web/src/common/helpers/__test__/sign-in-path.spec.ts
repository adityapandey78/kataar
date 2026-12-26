import { describe, expect, it } from 'vitest';
import {
  BUYER_HOMES,
  loginPath,
  ORGANIZER_HOMES,
  pathWithin,
  signInPath,
  signupPath,
} from '@/common/helpers/sign-in-path';

const nextOf = (path: string) => new URLSearchParams(path.split('?')[1]).get('next');

describe('pathWithin', () => {
  it('returns to a page of the same store', () => {
    expect(
      pathWithin(
        ['/indie-nights'],
        nextOf(signInPath('indie-nights', '/indie-nights/events/1?x=2')),
      ),
    ).toBe('/indie-nights/events/1?x=2');
    expect(
      pathWithin(
        ['/indie-nights'],
        nextOf(signInPath('indie-nights', '/indie-nights/events/1#sections')),
      ),
    ).toBe('/indie-nights/events/1#sections');
  });

  it('returns a buyer without a store to their tickets or to Explore with its filters, and nowhere else', () => {
    expect(signInPath(null, '/tickets')).toBe('/sign-in?next=%2Ftickets');
    for (const path of ['/tickets', '/explore', '/explore?city=Goa&price=free']) {
      expect(pathWithin(BUYER_HOMES, nextOf(signInPath(null, path)))).toBe(path);
    }
    for (const path of ['/dashboard', '//evil.test']) {
      expect(pathWithin(BUYER_HOMES, nextOf(signInPath(null, path)))).toBe('/explore');
    }
  });

  it('returns an organizer to any of their pages, or to an invitation', () => {
    for (const path of ['/dashboard', '/dashboard/team', '/invitations/42']) {
      expect(pathWithin(ORGANIZER_HOMES, nextOf(loginPath(path)))).toBe(path);
      expect(pathWithin(ORGANIZER_HOMES, nextOf(signupPath(path)))).toBe(path);
    }
    expect(pathWithin(ORGANIZER_HOMES, '/indie-nights')).toBe('/dashboard');
  });

  it.each([
    null,
    '',
    '//evil.test',
    'https://evil.test/indie-nights',
    '/\\evil.test',
    'javascript:alert(1)',
    '/other-store',
    '/indie-nights-fake',
    '/indie-nights/../other',
  ])('goes to the store page instead of %s', (next) => {
    expect(pathWithin(['/indie-nights'], next)).toBe('/indie-nights');
  });
});
