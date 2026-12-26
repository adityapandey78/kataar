export const isFocusLost = () => document.activeElement === document.body;

export const focusMain = () => document.getElementById('main')?.focus({ preventScroll: true });

const WRONG_FIELD = '[aria-invalid="true"], :is(button, input, [tabindex])[data-wrong]';

/** Also a control that cannot be called invalid, such as a button that opens a calendar, or a sentence about several fields. */
export const focusFirstError = (container: HTMLElement | null) =>
  container?.querySelector<HTMLElement>(WRONG_FIELD)?.focus();
