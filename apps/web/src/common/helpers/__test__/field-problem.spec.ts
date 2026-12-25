import { describe, expect, it } from 'vitest';
import { fieldProblem } from '@/common/helpers/field-problem';

type Input = Parameters<typeof fieldProblem>[0];
const field = (validity: Partial<ValidityState>, rest: Partial<Input> = {}): Input => ({
  type: 'text',
  value: '',
  title: '',
  minLength: -1,
  validationMessage: "The browser's own words",
  validity: validity as ValidityState,
  ...rest,
});

describe('what is wrong with a field', () => {
  it.each([
    ['left empty', field({ valueMissing: true }), 'Fill this in first.'],
    ['only spaces', field({ patternMismatch: true }, { value: '   ' }), 'Fill this in first.'],
    ['no email', field({ valueMissing: true }, { type: 'email' }), 'Type the email first.'],
    [
      'an email without @',
      field({ typeMismatch: true }, { type: 'email', value: 'asdxcv' }),
      'Add an @, as in asha@example.com.',
    ],
    [
      'an email that ends at the @',
      field({ typeMismatch: true }, { type: 'email', value: 'asha@' }),
      'Add what comes after the @, like gmail.com.',
    ],
    [
      'half an email',
      field({ typeMismatch: true }, { type: 'email', value: '@gmail.com' }),
      'That email is not complete.',
    ],
    [
      'a short password',
      field({ tooShort: true }, { value: 'abc', minLength: 12 }),
      'Use at least 12 characters.',
    ],
    [
      'a rule of the page',
      field({ patternMismatch: true }, { value: '12', title: 'At least eight digits.' }),
      'At least eight digits.',
    ],
    ['anything else', field({ badInput: true }), "The browser's own words"],
  ])('%s', (_, input, words) => expect(fieldProblem(input)).toBe(words));
});
