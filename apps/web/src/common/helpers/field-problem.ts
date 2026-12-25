type Checked = Pick<
  HTMLInputElement,
  'type' | 'value' | 'title' | 'minLength' | 'validationMessage' | 'validity'
>;

/** What the browser found wrong with a field, in our words. */
export const fieldProblem = ({
  type,
  value,
  title,
  minLength,
  validationMessage,
  validity,
}: Checked): string => {
  const { valueMissing, patternMismatch, typeMismatch, tooShort } = validity;
  const email = type === 'email';
  if (valueMissing || (patternMismatch && !value.trim())) {
    return email ? 'Type the email first.' : 'Fill this in first.';
  }
  if (typeMismatch && email && !value.includes('@')) {
    return 'Add an @, as in asha@example.com.';
  }
  if (typeMismatch && email) {
    return value.endsWith('@')
      ? 'Add what comes after the @, like gmail.com.'
      : 'That email is not complete.';
  }
  // The page's own rule, which it says in the title
  if (patternMismatch && title) {
    return title;
  }
  if (tooShort) {
    return `Use at least ${minLength} characters.`;
  }
  return validationMessage;
};
