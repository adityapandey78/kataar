import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '@kataar/shared';
import { languageName, languagesInWords } from '@/common/helpers/languages';

describe('languages', () => {
  it('all have a name of their own', () => {
    const names = LANGUAGES.map(languageName);
    expect(new Set(names).size).toBe(LANGUAGES.length);
    expect(names.every((name) => /^[A-Z][a-z]{3,}/.test(name))).toBe(true);
  });

  it('stand in one sentence', () => {
    expect(languagesInWords(['hi'])).toBe('Hindi');
    expect(languagesInWords(['hi', 'en', 'ta'])).toBe('Hindi, English and Tamil');
  });
});
