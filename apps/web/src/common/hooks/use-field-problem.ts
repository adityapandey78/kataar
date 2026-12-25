import { type SyntheticEvent, useState } from 'react';
import { fieldProblem } from '@/common/helpers/field-problem';

type Control = HTMLInputElement | HTMLTextAreaElement;

/**
 * Says what the browser finds wrong when a form is sent, in the field's own place instead of the browser's box. It goes once it is no longer true,
 * and nothing new is said before the form is sent again. Empty and not null: something was wrong here, so its line stays, and no button moves up under a finger.
 */
export const useFieldProblem = () => {
  const [problem, setProblem] = useState<string | null>(null);
  return {
    problem,
    onInvalid: (event: SyntheticEvent<Control>) => {
      // Without its box the browser does not take them to the field either
      event.preventDefault();
      const field = event.currentTarget;
      setProblem(fieldProblem(field as HTMLInputElement));
      if (!field.form || field.form.querySelector(':is(input, textarea):invalid') === field) {
        field.focus();
      }
    },
    onInput: ({ currentTarget }: SyntheticEvent<Control>) => {
      if (
        problem &&
        (currentTarget.validity.valid ||
          fieldProblem(currentTarget as HTMLInputElement) !== problem)
      ) {
        setProblem('');
      }
    },
  };
};
