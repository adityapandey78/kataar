import { describe, expect, it } from 'vitest';
import { returnPath, signInPath } from '@/common/helpers/sign-in-path';

describe('returnPath', () => {
  it('returns to a page of the same store', () => {
    const next = new URLSearchParams(signInPath('indie-nights', '/indie-nights/events/1?x=2').split('?')[1]).get('next');
    expect(returnPath('indie-nights', next)).toBe('/indie-nights/events/1?x=2');
  });

  it.each([null, '', '//evil.test', 'https://evil.test/indie-nights', '/\\evil.test', 'javascript:alert(1)', '/other-store', '/indie-nights-fake', '/indie-nights/../other'])(
    'goes to the store page instead of %s',
    (next) => {
      expect(returnPath('indie-nights', next)).toBe('/indie-nights');
    },
  );
});
