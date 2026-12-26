import type { CheckedInput } from '@/common/types/helpers';

export const fieldProblem = ({
  type,
  value,
  title,
  minLength,
  validationMessage,
  validity,
}: CheckedInput): string => {
  const { valueMissing, patternMismatch, typeMismatch, tooShort } = validity;
  const isEmail = type === 'email';
  if (valueMissing || (patternMismatch && !value.trim())) {
    return isEmail ? 'Type the email first.' : 'Fill this in first.';
  }
  if (typeMismatch && isEmail && !value.includes('@')) {
    return 'Add an @, as in asha@example.com.';
  }
  if (typeMismatch && isEmail) {
    return value.endsWith('@')
      ? 'Add what comes after the @, like gmail.com.'
      : 'That email is not complete.';
  }
  if (patternMismatch && title) {
    return title;
  }
  if (tooShort) {
    return `Use at least ${minLength} characters.`;
  }
  return validationMessage;
};
