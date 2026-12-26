import { type SyntheticEvent, useState } from 'react';
import { fieldProblem } from '@/common/helpers/field-problem';
import type { TextControl } from '@/common/types/hooks';

/** Empty and not null: something was wrong here, so its line stays, and no button moves up under a finger. */
export const useFieldProblem = () => {
  const [problem, setProblem] = useState<string | null>(null);
  return {
    problem,
    onInvalid: (event: SyntheticEvent<TextControl>) => {
      // Without its box the browser does not take them to the field either
      event.preventDefault();
      const field = event.currentTarget;
      setProblem(fieldProblem(field as HTMLInputElement));
      if (!field.form || field.form.querySelector(':is(input, textarea):invalid') === field) {
        field.focus();
      }
    },
    onInput: ({ currentTarget }: SyntheticEvent<TextControl>) => {
      if (!problem) {
        return;
      }
      const isSolved =
        currentTarget.validity.valid || fieldProblem(currentTarget as HTMLInputElement) !== problem;
      if (isSolved) {
        setProblem('');
      }
    },
  };
};
